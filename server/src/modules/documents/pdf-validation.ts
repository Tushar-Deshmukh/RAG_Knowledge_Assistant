import DocumentValidationError from "./document-validation.error.js";

export interface PdfUploadInput {
  buffer: Buffer;
  mimetype: string;
  originalname: string;
}

const PDF_HEADER = Buffer.from("%PDF-", "ascii");

export function validatePdfUpload(
  file: PdfUploadInput | undefined,
): PdfUploadInput {
  if (!file) {
    throw new DocumentValidationError("FILE_REQUIRED");
  }

  if (file.mimetype !== "application/pdf") {
    throw new DocumentValidationError("UNSUPPORTED_FILE_TYPE");
  }

  if (!file.buffer.subarray(0, PDF_HEADER.length).equals(PDF_HEADER)) {
    throw new DocumentValidationError("UNSUPPORTED_FILE_TYPE");
  }

  return file;
}
