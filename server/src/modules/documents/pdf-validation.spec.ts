import { describe, it, expect } from "vitest";
import { validatePdfUpload } from "./pdf-validation.js";

describe("validatePdfUpload", () => {
  it("rejects a missing file", () => {
    expect(() => validatePdfUpload(undefined)).toThrow(
      expect.objectContaining({
        code: "FILE_REQUIRED",
      }),
    );
  });

  it("rejects an unsupported declared MIME type", () => {
    const file = {
      buffer: Buffer.from("%PDF-1.7\n"),
      mimetype: "text/plain",
      originalname: "sample.pdf",
    };

    expect(() => validatePdfUpload(file)).toThrow(
      expect.objectContaining({
        code: "UNSUPPORTED_FILE_TYPE",
      }),
    );
  });

  it("rejects non-PDF bytes declared as a PDF", () => {
    const file = {
      buffer: Buffer.from("This is plain text."),
      mimetype: "application/pdf",
      originalname: "sample.pdf",
    };

    expect(() => validatePdfUpload(file)).toThrow(
      expect.objectContaining({
        code: "UNSUPPORTED_FILE_TYPE",
      }),
    );
  });

  it("rejects an empty file buffer", () => {
    const file = {
      buffer: Buffer.alloc(0),
      mimetype: "application/pdf",
      originalname: "sample.pdf",
    };

    expect(() => validatePdfUpload(file)).toThrow(
      expect.objectContaining({
        code: "UNSUPPORTED_FILE_TYPE",
      }),
    );
  });

  it("rejects a buffer shorter than the PDF header", () => {
    const file = {
      buffer: Buffer.from("%PD"),
      mimetype: "application/pdf",
      originalname: "sample.pdf",
    };

    expect(() => validatePdfUpload(file)).toThrow(
      expect.objectContaining({
        code: "UNSUPPORTED_FILE_TYPE",
      }),
    );
  });

  it("returns the original input when preliminary checks pass", () => {
    const file = {
      buffer: Buffer.from("%PDF-1.7\nnot a complete PDF"),
      mimetype: "application/pdf",
      originalname: "sample.pdf",
    };

    const result = validatePdfUpload(file);

    expect(result).toBe(file);
  });
});
