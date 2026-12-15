export type DocumentErrorCode =
  | "FILE_REQUIRED"
  | "UNSUPPORTED_FILE_TYPE"
  | "INVALID_PDF"
  | "PDF_PAGE_LIMIT_EXCEEDED"
  | "PDF_TEXT_UNAVAILABLE";

export default class DocumentValidationError extends Error {
  constructor(readonly code: DocumentErrorCode) {
    super("Document validation failed.");
    this.name = "DocumentValidationError";
  }
}
