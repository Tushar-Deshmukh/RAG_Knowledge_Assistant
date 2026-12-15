import type { ExtractedPdf } from "./pdf-extraction.types.js";

export interface DocumentUploadResult extends ExtractedPdf {
  documentId: string;
  status: "processing";
}
