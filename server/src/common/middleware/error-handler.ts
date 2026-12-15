import type { Request, Response, NextFunction } from "express";
import { logger } from "../logging/logger.js";
import multer from "multer";
import DocumentValidationError, {
  type DocumentErrorCode,
} from "../../modules/documents/document-validation.error.js";
import { UploadCapacityError } from "../../modules/documents/upload-capacity.error.js";

const invalidUploadCodes = [
  "LIMIT_FILE_COUNT",
  "LIMIT_FIELD_COUNT",
  "LIMIT_UNEXPECTED_FILE",
];

const documentErrorResponses: Record<
  DocumentErrorCode,
  { status: number; message: string }
> = {
  FILE_REQUIRED: {
    status: 400,
    message: "Upload a PDF using the 'file' field.",
  },
  UNSUPPORTED_FILE_TYPE: {
    status: 415,
    message: "Only PDF files are supported.",
  },
  INVALID_PDF: {
    status: 422,
    message: "The PDF could not be read.",
  },
  PDF_PAGE_LIMIT_EXCEEDED: {
    status: 422,
    message: "The PDF exceeds the allowed page count.",
  },
  PDF_TEXT_UNAVAILABLE: {
    status: 422,
    message: "The PDF contains no extractable text.",
  },
};

export function errorHandler(
  error: unknown,
  req: Request,
  res: Response,
  next: NextFunction,
) {
  logger.error(
    {
      event: "http_request_failed",
      method: req.method,
      responseStarted: res.headersSent,
    },
    "Request processing failed",
  );

  if (res.headersSent) {
    next(error);
    return;
  }

  if (error instanceof UploadCapacityError) {
    return res.status(503).json({
      error: {
        code: "UPLOAD_CAPACITY_EXCEEDED",
        message: "The server is busy processing uploads. Try again later.",
      },
    });
  }

  if (error instanceof DocumentValidationError) {
    const response = documentErrorResponses[error.code];
    return res.status(response.status).json({
      error: {
        code: error.code,
        message: response.message,
      },
    });
  }

  if (error instanceof multer.MulterError && error.code === "LIMIT_FILE_SIZE") {
    return res.status(413).json({
      error: {
        code: "LIMIT_FILE_SIZE",
        message: "Uploaded file exceeds the allowed size.",
      },
    });
  }

  if (
    error instanceof multer.MulterError &&
    invalidUploadCodes.includes(error.code)
  ) {
    return res.status(400).json({
      error: {
        code: error.code,
        message: "Invalid upload request.",
      },
    });
  }

  return res.status(500).json({
    error: {
      code: "INTERNAL_SERVER_ERROR",
      message: "An unexpected error occurred.",
    },
  });
}
