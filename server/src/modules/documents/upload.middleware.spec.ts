import express, { type ErrorRequestHandler } from "express";
import request from "supertest";
import { describe, expect, it } from "vitest";
import { MAX_UPLOAD_BYTES, uploadSingle } from "./upload.middleware.js";
import multer from "multer";

const captureError: ErrorRequestHandler = (
  error: unknown,
  _req,
  res,
  _next,
) => {
  if (error instanceof multer.MulterError) {
    const status = error.code === "LIMIT_FILE_SIZE" ? 413 : 400;
    res.status(status).json({ code: error.code });
    return;
  }

  res.sendStatus(500);
};

function createUploadTestApp() {
  const app = express();

  app.post("/upload", uploadSingle, (_req, res) => {
    res.sendStatus(204);
  });
  app.use(captureError);

  return app;
}

describe("upload middleware", () => {
  it("receives one file without changing its bytes", async () => {
    const payload = Buffer.from("upload test bytes");

    const app = express();

    app.post("/upload", uploadSingle, (req, res) => {
      return res.json({
        size: req.file?.size,
        matchesInput: req.file?.buffer.equals(payload),
      });
    });

    const response = await request(app)
      .post("/upload")
      .attach("file", payload, {
        filename: "sample.pdf",
        contentType: "application/pdf",
      });

    expect(response.status).toBe(200);
    expect(response.body).toEqual({
      size: payload.length,
      matchesInput: true,
    });
  });

  it("rejects a file larger than 10 MiB", async () => {
    const app = createUploadTestApp();
    const payload = Buffer.alloc(MAX_UPLOAD_BYTES + 1);

    const response = await request(app)
      .post("/upload")
      .attach("file", payload, {
        filename: "sample.pdf",
        contentType: "application/pdf",
      });

    expect(response.status).toBe(413);
    expect(response.body).toEqual({
      code: "LIMIT_FILE_SIZE",
    });
  });

  it("rejects a file under an unexpected field name", async () => {
    const app = createUploadTestApp();
    const payload = Buffer.from("upload test bytes");

    const response = await request(app)
      .post("/upload")
      .attach("document", payload, {
        filename: "sample.pdf",
        contentType: "application/pdf",
      });

    expect(response.status).toBe(400);
    expect(response.body).toEqual({ code: "LIMIT_UNEXPECTED_FILE" });
  });

  it("rejects multiple files", async () => {
    const app = createUploadTestApp();
    const payload = Buffer.from("upload test bytes");

    const response = await request(app)
      .post("/upload")
      .attach("file", payload, {
        filename: "first.pdf",
        contentType: "application/pdf",
      })
      .attach("file", payload, {
        filename: "second.pdf",
        contentType: "application/pdf",
      });

    expect(response.status).toBe(400);
    expect(response.body).toEqual({ code: "LIMIT_FILE_COUNT" });
  });

  it("rejects additional text fields", async () => {
    const app = createUploadTestApp();
    const payload = Buffer.from("upload test bytes");

    const response = await request(app)
      .post("/upload")
      .field("title", "Example")
      .attach("file", payload, {
        filename: "sample.pdf",
        contentType: "application/pdf",
      });

    expect(response.status).toBe(400);
    expect(response.body).toEqual({ code: "LIMIT_FIELD_COUNT" });
  });
});
