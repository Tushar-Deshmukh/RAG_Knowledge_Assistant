import express, { type Request, type Response } from "express";
import { once } from "node:events";
import { createServer, request as httpRequest } from "node:http";
import request from "supertest";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { logger } from "../../common/logging/logger.js";
import { errorHandler } from "../../common/middleware/error-handler.js";
import { createCapacityLimitedUpload } from "./upload-capacity.middleware.js";

function createSignal() {
  let resolve!: () => void;
  const promise = new Promise<void>((resolvePromise) => {
    resolve = resolvePromise;
  });
  return { promise, resolve };
}

describe("createCapacityLimitedUpload", () => {
  beforeEach(() => {
    vi.spyOn(logger, "error").mockImplementation(() => {});
  });

  afterEach(() => {
    vi.restoreAllMocks();
  });

  it("rejects another request while admitted work is still pending", async () => {
    const started = createSignal();
    const finish = createSignal();
    const work = vi.fn(async (_req: Request, res: Response) => {
      started.resolve();
      await finish.promise;
      res.sendStatus(204);
    });
    const app = express();
    app.post("/upload", createCapacityLimitedUpload(1, work));
    app.use(errorHandler);

    // Supertest requests start when consumed; attaching then starts this one
    // without waiting for its response before sending the competing request.
    const firstResponse = request(app)
      .post("/upload")
      .then((response) => response);

    try {
      await started.promise;

      const response = await request(app).post("/upload");

      expect(response.status).toBe(503);
      expect(response.headers["content-type"]).toContain("application/json");
      expect(response.body).toEqual({
        error: {
          code: "UPLOAD_CAPACITY_EXCEEDED",
          message: "The server is busy processing uploads. Try again later.",
        },
      });
      expect(work).toHaveBeenCalledTimes(1);
    } finally {
      // Always let the admitted request finish, even if an assertion fails.
      finish.resolve();
      await firstResponse;
    }
  });

  it("holds capacity after a client disconnects until its work settles", async () => {
    const started = createSignal();
    const finish = createSignal();
    const disconnected = createSignal();
    const work = vi.fn(async (_req: Request, res: Response) => {
      started.resolve();
      await finish.promise;
      if (!res.destroyed) res.sendStatus(204);
    });
    const app = express();
    app.post("/upload", createCapacityLimitedUpload(1, work));
    app.use(errorHandler);
    const server = createServer(app);
    server.on("request", (incoming, response) => {
      if (incoming.headers["x-held-work"]) {
        response.once("close", disconnected.resolve);
      }
    });
    server.listen(0, "127.0.0.1");
    await once(server, "listening");
    const address = server.address();
    if (!address || typeof address === "string") {
      throw new Error("Expected a TCP test server address.");
    }

    const client = httpRequest({
      hostname: "127.0.0.1",
      port: address.port,
      method: "POST",
      path: "/upload",
      headers: { "x-held-work": "first" },
    });
    client.on("error", () => {}); // This client is intentionally disconnected.
    client.end();

    try {
      await started.promise;
      client.destroy();
      await disconnected.promise;

      const busyResponse = await request(server).post("/upload");
      expect(busyResponse.status).toBe(503);
      expect(work).toHaveBeenCalledTimes(1);

      const firstWorkResult = work.mock.results[0];
      if (firstWorkResult.type !== "return") {
        throw new Error("Expected pending asynchronous work.");
      }
      finish.resolve();
      // The wrapper registered its await first, so its finally runs before
      // this continuation observes fulfillment of the same work promise.
      await firstWorkResult.value;

      const recoveryResponse = await request(server).post("/upload");
      expect(recoveryResponse.status).toBe(204);
      expect(work).toHaveBeenCalledTimes(2);
    } finally {
      client.destroy();
      finish.resolve();
      await Promise.allSettled(
        work.mock.results
          .filter((result) => result.type === "return")
          .map((result) => result.value),
      );
      await new Promise<void>((resolve, reject) => {
        server.close((error) => (error ? reject(error) : resolve()));
      });
    }
  });

  it("admits another request after successful work finishes", async () => {
    const work = vi.fn(async (_req: Request, res: Response) => {
      await Promise.resolve();
      res.sendStatus(204);
    });
    const app = express();
    app.post("/upload", createCapacityLimitedUpload(1, work));
    app.use(errorHandler);

    const firstResponse = await request(app).post("/upload");
    const secondResponse = await request(app).post("/upload");

    expect(firstResponse.status).toBe(204);
    expect(secondResponse.status).toBe(204);
    expect(work).toHaveBeenCalledTimes(2);
  });

  it("forwards work failures and admits another request afterward", async () => {
    const failure = new TypeError("TEST_PRIVATE_WORK_FAILURE");
    const work = vi.fn(async (_req: Request, res: Response) => {
      await Promise.resolve();
      res.sendStatus(204);
    });
    work.mockRejectedValueOnce(failure);
    const app = express();
    app.post("/upload", createCapacityLimitedUpload(1, work));
    app.use(errorHandler);

    const firstResponse = await request(app).post("/upload");
    const secondResponse = await request(app).post("/upload");

    expect(firstResponse.status).toBe(500);
    expect(firstResponse.headers["content-type"]).toContain("application/json");
    expect(firstResponse.body).toEqual({
      error: {
        code: "INTERNAL_SERVER_ERROR",
        message: "An unexpected error occurred.",
      },
    });
    expect(secondResponse.status).toBe(204);
    expect(work).toHaveBeenCalledTimes(2);
  });
});
