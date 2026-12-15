import express, { type ErrorRequestHandler } from "express";
import multer from "multer";
import request from "supertest";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { logger } from "../../common/logging/logger.js";
import { errorHandler } from "../../common/middleware/error-handler.js";
import { receiveUpload } from "./receive-upload.js";
import { MAX_UPLOAD_BYTES } from "./upload.middleware.js";

describe("receiveUpload", () => {
  beforeEach(() => {
    vi.spyOn(logger, "error").mockImplementation(() => {});
  });

  afterEach(() => {
    vi.restoreAllMocks();
  });

  it("populates req.file with the uploaded metadata and unchanged bytes", async () => {
    const payload = Buffer.from("Upload adapter test bytes");
    const app = express();
    app.post("/upload", async (req, res) => {
      await receiveUpload(req, res);
      res.json({
        filename: req.file?.originalname,
        mimetype: req.file?.mimetype,
        size: req.file?.size,
        matchesInput: req.file?.buffer.equals(payload),
      });
    });
    app.use(errorHandler);

    const response = await request(app)
      .post("/upload")
      .attach("file", payload, {
        filename: "sample.pdf",
        contentType: "application/pdf",
      });

    expect(response.status).toBe(200);
    expect(response.headers["content-type"]).toContain("application/json");
    expect(response.body).toEqual({
      filename: "sample.pdf",
      mimetype: "application/pdf",
      size: payload.length,
      matchesInput: true,
    });
  });

  it("resolves without req.file when the request contains no upload", async () => {
    const app = express();
    app.post("/upload", async (req, res) => {
      await receiveUpload(req, res);
      res.json({ hasFile: req.file !== undefined });
    });
    app.use(errorHandler);

    const response = await request(app).post("/upload");

    expect(response.status).toBe(200);
    expect(response.body).toEqual({ hasFile: false });
  });

  it.each([
    {
      name: "an unexpected field",
      field: "document",
      oversized: false,
      code: "LIMIT_UNEXPECTED_FILE",
      status: 400,
      message: "Invalid upload request.",
    },
    {
      name: "an oversized file",
      field: "file",
      oversized: true,
      code: "LIMIT_FILE_SIZE",
      status: 413,
      message: "Uploaded file exceeds the allowed size.",
    },
  ])(
    "rejects with the Multer error for $name",
    async ({ field, oversized, code, status, message }) => {
      const app = express();
      const afterUpload = vi.fn();
      const forwardedErrors: unknown[] = [];
      app.post("/upload", async (req, res) => {
        await receiveUpload(req, res);
        afterUpload();
        res.sendStatus(204);
      });
      const observeError: ErrorRequestHandler = (
        error: unknown,
        _req,
        _res,
        next,
      ) => {
        forwardedErrors.push(error);
        next(error);
      };
      app.use(observeError);
      app.use(errorHandler);

      const payload = oversized
        ? Buffer.alloc(MAX_UPLOAD_BYTES + 1)
        : Buffer.from("Upload bytes");
      const response = await request(app)
        .post("/upload")
        .attach(field, payload, {
          filename: "sample.pdf",
          contentType: "application/pdf",
        });

      expect(afterUpload).not.toHaveBeenCalled();
      expect(forwardedErrors).toHaveLength(1);
      expect(forwardedErrors[0]).toBeInstanceOf(multer.MulterError);
      expect(forwardedErrors[0]).toMatchObject({ code });
      expect(response.status).toBe(status);
      expect(response.headers["content-type"]).toContain("application/json");
      expect(response.body).toEqual({ error: { code, message } });
    },
  );
});
