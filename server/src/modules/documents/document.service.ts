import { validatePdfUpload, type PdfUploadInput } from "./pdf-validation.js";
import { extractPdfText } from "./pdf-extraction.service.js";
import type { DocumentUploadResult } from "./document.types.js";
import { logger } from "../../common/logging/logger.js";
import {
  createProcessingDocument,
  markDocumentFailed,
  saveDocumentPageCount,
} from "./document.repository.js";

export async function processPdfUpload(
  file: PdfUploadInput | undefined,
): Promise<DocumentUploadResult> {
  const validatedFile = validatePdfUpload(file);
  const document = await createProcessingDocument(validatedFile.originalname);

  try {
    const extracted = await extractPdfText(validatedFile.buffer);
    const updateResult = await saveDocumentPageCount(
      document._id,
      extracted.pageCount,
    );

    if (!updateResult.acknowledged || updateResult.matchedCount !== 1) {
      throw new Error("Document page count could not be saved.");
    }

    return {
      ...extracted,
      documentId: document._id.toString(),
      status: "processing",
    };
  } catch (error) {
    let failureRecorded = false;
    try {
      const updateResult = await markDocumentFailed(document._id);
      failureRecorded =
        updateResult.acknowledged && updateResult.matchedCount === 1;
    } catch {
      // Report this secondary failure below while preserving the original error.
    }

    if (!failureRecorded) {
      logger.error(
        {
          event: "document_failure_status_update_failed",
          documentId: document._id.toString(),
        },
        "Could not record document processing failure",
      );
    }

    throw error;
  }
}
