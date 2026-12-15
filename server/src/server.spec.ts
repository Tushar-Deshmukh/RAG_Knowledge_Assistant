import { once } from "node:events";
import { request as httpRequest } from "node:http";
import request from "supertest";
import { afterEach, describe, expect, it, vi } from "vitest";
import { logger } from "./common/logging/logger.js";
import { createTestPdf } from "./modules/documents/pdf.fixture.js";
import { createHttpServer } from "./server.js";

vi.mock("./modules/documents/document.repository.js", async () => {
  const { createDocumentRepositoryFixture } =
    await import("./modules/documents/document-repository.fixture.js");
  return createDocumentRepositoryFixture();
});

function createSignal() {
  let resolve!: () => void;
  const promise = new Promise<void>((resolvePromise) => {
    resolve = resolvePromise;
  });
  return { promise, resolve };
}

function startStalledUpload(port: number, id: string) {
  const client = httpRequest({
    hostname: "127.0.0.1",
    port,
    method: "POST",
    path: "/api/documents",
    headers: {
      "content-type": "multipart/form-data; boundary=timeout-test",
      "x-stalled-upload": id,
    },
  });
  const response = new Promise<number | undefined>((resolve, reject) => {
    client.once("error", reject);
    client.once("response", (incoming) => {
      incoming.once("error", reject);
      incoming.once("end", () => resolve(incoming.statusCode));
      incoming.resume();
    });
  });
  client.write(
    "--timeout-test\r\n" +
      'Content-Disposition: form-data; name="file"; filename="sample.pdf"\r\n' +
      "Content-Type: application/pdf\r\n\r\n%PDF-1.7\n",
  );
  // Deliberately omit the closing multipart boundary and request end.
  return { client, response };
}

afterEach(() => {
  vi.restoreAllMocks();
});

describe("createHttpServer", () => {
  it("creates an unbound server with finite request and header deadlines", () => {
    const server = createHttpServer();

    expect(server.listening).toBe(false);
    expect(server.requestTimeout).toBe(30_000);
    expect(server.headersTimeout).toBe(10_000);
  });

  it("serves the real health endpoint", async () => {
    const server = createHttpServer();
    server.listen(0, "127.0.0.1");
    await once(server, "listening");
    try {
      const response = await request(server).get("/health");
      expect(response.status).toBe(200);
      expect(response.body).toEqual({ status: "ok" });
    } finally {
      await new Promise<void>((resolve, reject) => {
        server.close((error) => (error ? reject(error) : resolve()));
      });
    }
  });

  it("returns 408 for stalled uploads and restores capacity afterward", async () => {
    const firstStarted = createSignal();
    const secondStarted = createSignal();
    const failuresHandled = createSignal();
    const logSpy = vi.spyOn(logger, "error").mockImplementation(() => {});
    const server = createHttpServer();
    // Shorten reception deadlines for this real-network test. The factory's
    // production defaults are checked separately; its check interval is retained.
    server.requestTimeout = 1_000;
    server.headersTimeout = 1_000;
    server.on("request", (incoming) => {
      const id = incoming.headers["x-stalled-upload"];
      if (id === "first") incoming.once("data", firstStarted.resolve);
      if (id === "second") incoming.once("data", secondStarted.resolve);
    });
    server.listen(0, "127.0.0.1");
    await once(server, "listening");
    const address = server.address();
    if (!address || typeof address === "string") {
      throw new Error("Expected a TCP test server address.");
    }

    const first = startStalledUpload(address.port, "first");
    const second = startStalledUpload(address.port, "second");
    const responses = Promise.all([first.response, second.response]);
    const pdf = createTestPdf(["Document text"]);

    try {
      await Promise.all([firstStarted.promise, secondStarted.promise]);
      const busyResponse = await request(server)
        .post("/api/documents")
        .attach("file", pdf, {
          filename: "busy.pdf",
          contentType: "application/pdf",
        });
      expect(busyResponse.status).toBe(503);

      let failures = 0;
      logSpy.mockImplementation(() => {
        failures++;
        if (failures === 2) failuresHandled.resolve();
      });

      expect(await responses).toEqual([408, 408]);
      // Wait for the actual Multer failures, not just the client-side responses.
      await failuresHandled.promise;

      const recoveryResponse = await request(server)
        .post("/api/documents")
        .attach("file", pdf, {
          filename: "recovery.pdf",
          contentType: "application/pdf",
        });

      expect(recoveryResponse.status).toBe(200);
      expect(recoveryResponse.body).toEqual({
        data: {
          pageCount: 1,
          documentId: expect.stringMatching(/^[a-f0-9]{24}$/),
          status: "processing",
          pages: [{ pageNumber: 1, text: "Document text" }],
        },
      });
    } finally {
      first.client.destroy();
      second.client.destroy();
      await Promise.allSettled([responses]);
      await new Promise<void>((resolve, reject) => {
        server.close((error) => (error ? reject(error) : resolve()));
      });
    }
  });
});
