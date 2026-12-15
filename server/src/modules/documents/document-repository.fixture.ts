import { vi } from "vitest";
import DocumentModel from "./document.model.js";
import type * as Repository from "./document.repository.js";

// Isolate only database writes in HTTP tests. Upload handling, validation,
// service orchestration, and PDF extraction continue to use production code.
export function createDocumentRepositoryFixture() {
  const updateResult = {
    acknowledged: true,
    matchedCount: 1,
    modifiedCount: 1,
    upsertedCount: 0,
    upsertedId: null,
  };

  return {
    createProcessingDocument: vi.fn<typeof Repository.createProcessingDocument>(
      async (originalFilename) =>
        new DocumentModel({ originalFilename, status: "processing" }),
    ),
    saveDocumentPageCount: vi.fn<typeof Repository.saveDocumentPageCount>(
      async () => ({ ...updateResult }),
    ),
    markDocumentFailed: vi.fn<typeof Repository.markDocumentFailed>(
      async () => ({ ...updateResult }),
    ),
  };
}
