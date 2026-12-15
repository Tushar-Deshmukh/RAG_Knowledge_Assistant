import express, { type ErrorRequestHandler } from "express";
import request from "supertest";
import { describe, expect, it, afterEach, vi } from "vitest";
import { errorHandler } from "./error-handler.js";
import { logger } from "../logging/logger.js";
import multer from "multer";
import DocumentValidationError from "../../modules/documents/document-validation.error.js";
import { UploadCapacityError } from "../../modules/documents/upload-capacity.error.js";

describe("error handler", () => {
  afterEach(() => {
    vi.restoreAllMocks();
  });

  it("returns a safe JSON 500 without exposing error details", async () => {
    const app = express();
    const logSpy = vi.spyOn(logger, "error").mockImplementation(() => {});

    app.get("/fail", () => {
      throw new Error("TEST_PRIVATE_DETAIL");
    });

    app.use(errorHandler);

    const response = await request(app).get("/fail");

    expect(logSpy).toHaveBeenCalledTimes(1);

    expect(logSpy).toHaveBeenCalledWith(
      {
        event: "http_request_failed",
        method: "GET",
        responseStarted: false,
      },
      "Request processing failed",
    );

    expect(response.status).toBe(500);
    expect(response.headers["content-type"]).toContain("application/json");
    expect(response.body).toEqual({
      error: {
        code: "INTERNAL_SERVER_ERROR",
        message: "An unexpected error occurred.",
      },
    });
  });

  it("returns a safe JSON 503 when upload capacity is exhausted", async () => {
    const app = express();
    const logSpy = vi.spyOn(logger, "error").mockImplementation(() => {});
    const error = new UploadCapacityError();
    error.message = "TEST_PRIVATE_CAPACITY_DETAIL";

    app.post("/busy-upload", () => {
      throw error;
    });
    app.use(errorHandler);

    const response = await request(app).post("/busy-upload");

    expect(response.status).toBe(503);
    expect(response.headers["content-type"]).toContain("application/json");
    expect(response.body).toEqual({
      error: {
        code: "UPLOAD_CAPACITY_EXCEEDED",
        message: "The server is busy processing uploads. Try again later.",
      },
    });
    expect(logSpy).toHaveBeenCalledTimes(1);
    expect(logSpy).toHaveBeenCalledWith(
      {
        event: "http_request_failed",
        method: "POST",
        responseStarted: false,
      },
      "Request processing failed",
    );
  });

  it("delegates errors when the response has already started", async () => {
    const app = express();

    const logSpy = vi.spyOn(logger, "error").mockImplementation(() => {});

    const streamFailure = new Error("STREAM_FAILURE");

    app.get("/write-response", (_, res) => {
      res.write("partial response");

      throw streamFailure;
    });

    app.use(errorHandler);

    const forwardedErrors: unknown[] = [];

    const fallback: ErrorRequestHandler = (
      error: unknown,
      _req,
      res,
      _next,
    ) => {
      forwardedErrors.push(error);
      res.end();
    };

    app.use(fallback);

    const response = await request(app).get("/write-response");

    expect(logSpy).toHaveBeenCalledTimes(1);

    expect(logSpy).toHaveBeenCalledWith(
      {
        event: "http_request_failed",
        method: "GET",
        responseStarted: true,
      },
      "Request processing failed",
    );

    expect(forwardedErrors).toHaveLength(1);
    expect(forwardedErrors[0]).toBe(streamFailure);
    expect(response.text).toBe("partial response");
  });

  for (const code of [
    "LIMIT_FILE_COUNT",
    "LIMIT_FIELD_COUNT",
    "LIMIT_UNEXPECTED_FILE",
  ] as const) {
    it(`returns a safe JSON 400 for ${code}`, async () => {
      const app = express();
      const logSpy = vi.spyOn(logger, "error").mockImplementation(() => {});

      app.post("/invalid-upload", () => {
        throw new multer.MulterError(code);
      });

      app.use(errorHandler);

      const response = await request(app).post("/invalid-upload");

      expect(response.status).toBe(400);
      expect(response.headers["content-type"]).toContain("application/json");
      expect(response.body).toEqual({
        error: {
          code,
          message: "Invalid upload request.",
        },
      });

      expect(logSpy).toHaveBeenCalledTimes(1);
      expect(logSpy).toHaveBeenCalledWith(
        {
          event: "http_request_failed",
          method: "POST",
          responseStarted: false,
        },
        "Request processing failed",
      );
    });
  }

  for (const { code, status, message } of [
    {
      code: "FILE_REQUIRED",
      status: 400,
      message: "Upload a PDF using the 'file' field.",
    },
    {
      code: "UNSUPPORTED_FILE_TYPE",
      status: 415,
      message: "Only PDF files are supported.",
    },
    {
      code: "INVALID_PDF",
      status: 422,
      message: "The PDF could not be read.",
    },
    {
      code: "PDF_PAGE_LIMIT_EXCEEDED",
      status: 422,
      message: "The PDF exceeds the allowed page count.",
    },
    {
      code: "PDF_TEXT_UNAVAILABLE",
      status: 422,
      message: "The PDF contains no extractable text.",
    },
  ] as const) {
    it(`returns safe JSON ${status} for ${code}`, async () => {
      const app = express();
      const logSpy = vi.spyOn(logger, "error").mockImplementation(() => {});
      const error = new DocumentValidationError(code);
      error.message = "TEST_PRIVATE_PARSER_DETAIL";

      app.post("/invalid-document", () => {
        throw error;
      });
      app.use(errorHandler);

      const response = await request(app).post("/invalid-document");

      expect(response.status).toBe(status);
      expect(response.headers["content-type"]).toContain("application/json");
      expect(response.body).toEqual({ error: { code, message } });
      expect(logSpy).toHaveBeenCalledTimes(1);
      expect(logSpy).toHaveBeenCalledWith(
        {
          event: "http_request_failed",
          method: "POST",
          responseStarted: false,
        },
        "Request processing failed",
      );
    });
  }

  it("returns a safe JSON 413 for an oversized upload", async () => {
    const app = express();

    const logSpy = vi.spyOn(logger, "error").mockImplementation(() => {});

    app.post("/fail-upload", (_req, _res) => {
      throw new multer.MulterError("LIMIT_FILE_SIZE");
    });

    app.use(errorHandler);

    const response = await request(app).post("/fail-upload");

    expect(response.status).toBe(413);
    expect(response.headers["content-type"]).toContain("application/json");
    expect(response.body).toEqual({
      error: {
        code: "LIMIT_FILE_SIZE",
        message: "Uploaded file exceeds the allowed size.",
      },
    });

    expect(logSpy).toHaveBeenCalledTimes(1);
    expect(logSpy).toHaveBeenCalledWith(
      {
        event: "http_request_failed",
        method: "POST",
        responseStarted: false,
      },
      "Request processing failed",
    );
  });
});
