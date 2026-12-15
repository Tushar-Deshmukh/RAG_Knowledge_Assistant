import { once } from "node:events";
import { createServer, request as httpRequest } from "node:http";
import request from "supertest";
import { afterEach, describe, expect, it, vi } from "vitest";
import createApp from "../../app.js";
import { logger } from "../../common/logging/logger.js";
import { createTestPdf } from "./pdf.fixture.js";

vi.mock("./document.repository.js", async () => {
  const { createDocumentRepositoryFixture } =
    await import("./document-repository.fixture.js");
  return createDocumentRepositoryFixture();
});

function createSignal() {
  let resolve!: () => void;
  const promise = new Promise<void>((resolvePromise) => {
    resolve = resolvePromise;
  });
  return { promise, resolve };
}

// Send real multipart bytes but withhold the closing boundary so Multer must
// keep receiving the upload. No production upload or extraction code is mocked.
function startHeldUpload(port: number, id: string, payload: Buffer) {
  const boundary = "capacity-test-" + id;
  const client = httpRequest({
    hostname: "127.0.0.1",
    port,
    method: "POST",
    path: "/api/documents",
    headers: {
      "content-type": "multipart/form-data; boundary=" + boundary,
      "x-held-upload": id,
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
    "--" +
      boundary +
      "\r\n" +
      'Content-Disposition: form-data; name="file"; filename="sample.pdf"\r\n' +
      "Content-Type: application/pdf\r\n\r\n",
  );
  client.write(payload);

  return {
    response,
    abort: () => client.destroy(),
    finish: () => {
      if (!client.destroyed && !client.writableEnded) {
        client.end("\r\n--" + boundary + "--\r\n");
      }
    },
  };
}

afterEach(() => {
  vi.restoreAllMocks();
});

describe("document endpoint upload capacity", () => {
  it("releases an aborted upload's slot while another upload remains pending", async () => {
    const logSpy = vi.spyOn(logger, "error").mockImplementation(() => {});
    const firstStarted = createSignal();
    const secondStarted = createSignal();
    const abortHandled = createSignal();
    const server = createServer(createApp());
    server.on("request", (incoming) => {
      const id = incoming.headers["x-held-upload"];
      if (id === "first") incoming.once("data", firstStarted.resolve);
      if (id === "second") incoming.once("data", secondStarted.resolve);
    });
    server.listen(0, "127.0.0.1");
    await once(server, "listening");
    const address = server.address();
    if (!address || typeof address === "string") {
      throw new Error("Expected a TCP test server address.");
    }

    const pdf = createTestPdf(["Document text"]);
    const first = startHeldUpload(address.port, "first", pdf);
    const second = startHeldUpload(address.port, "second", pdf);
    // Attach the rejection assertion before intentionally destroying the client.
    const abortedResponse = expect(first.response).rejects.toBeInstanceOf(
      Error,
    );

    try {
      await Promise.all([firstStarted.promise, secondStarted.promise]);
      const busyResponse = await request(server)
        .post("/api/documents")
        .attach("file", pdf, {
          filename: "third.pdf",
          contentType: "application/pdf",
        });
      expect(busyResponse.status).toBe(503);

      // Observe the actual upload failure reaching the production error handler.
      // A client-side socket close alone does not prove server work has settled.
      logSpy.mockImplementationOnce(() => abortHandled.resolve());
      first.abort();
      await abortedResponse;
      await abortHandled.promise;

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
      second.finish();
      expect(await second.response).toBe(200);
    } finally {
      first.abort();
      second.finish();
      await Promise.allSettled([abortedResponse, second.response]);
      await new Promise<void>((resolve, reject) => {
        server.close((error) => (error ? reject(error) : resolve()));
      });
    }
  });

  it.each([
    { outcome: "successful extraction", invalid: false, status: 200 },
    { outcome: "PDF validation failure", invalid: true, status: 422 },
  ])(
    "rejects excess uploads and recovers after $outcome",
    async ({ invalid, status }) => {
      vi.spyOn(logger, "error").mockImplementation(() => {});
      const firstStarted = createSignal();
      const secondStarted = createSignal();
      const server = createServer(createApp());
      server.on("request", (incoming) => {
        const id = incoming.headers["x-held-upload"];
        if (id === "first") incoming.once("data", firstStarted.resolve);
        if (id === "second") incoming.once("data", secondStarted.resolve);
      });
      server.listen(0, "127.0.0.1");
      await once(server, "listening");
      const address = server.address();
      if (!address || typeof address === "string") {
        throw new Error("Expected a TCP test server address.");
      }

      const pdf = createTestPdf(["Document text"]);
      const payload = invalid
        ? Buffer.from("%PDF-1.7\nbroken PDF structure")
        : pdf;
      const first = startHeldUpload(address.port, "first", payload);
      const second = startHeldUpload(address.port, "second", payload);

      try {
        // Reading body data confirms both requests have entered the real upload
        // pipeline before we send the competing request. No timing sleeps.
        await Promise.all([firstStarted.promise, secondStarted.promise]);

        const busyResponse = await request(server)
          .post("/api/documents")
          .attach("file", pdf, {
            filename: "third.pdf",
            contentType: "application/pdf",
          });

        expect(busyResponse.status).toBe(503);
        expect(busyResponse.headers["content-type"]).toContain(
          "application/json",
        );
        expect(busyResponse.body).toEqual({
          error: {
            code: "UPLOAD_CAPACITY_EXCEEDED",
            message: "The server is busy processing uploads. Try again later.",
          },
        });

        first.finish();
        expect(await first.response).toBe(status);

        // The second upload is still pending: one released slot must be enough
        // for a new request to reach the real extractor successfully.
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
        second.finish();
        expect(await second.response).toBe(status);
      } finally {
        first.finish();
        second.finish();
        await Promise.allSettled([first.response, second.response]);
        await new Promise<void>((resolve, reject) => {
          server.close((error) => (error ? reject(error) : resolve()));
        });
      }
    },
  );
});
