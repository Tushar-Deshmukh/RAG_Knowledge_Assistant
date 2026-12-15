import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { processPdfUpload } from "./document.service.js";
import { extractPdfText } from "./pdf-extraction.service.js";
import DocumentModel from "./document.model.js";
import DocumentValidationError from "./document-validation.error.js";
import { logger } from "../../common/logging/logger.js";
import {
  createProcessingDocument,
  markDocumentFailed,
  saveDocumentPageCount,
} from "./document.repository.js";

vi.mock("./pdf-extraction.service.js", () => ({
  extractPdfText: vi.fn(),
}));

vi.mock("./document.repository.js", () => ({
  createProcessingDocument: vi.fn(),
  saveDocumentPageCount: vi.fn(),
  markDocumentFailed: vi.fn(),
}));

const file = {
  buffer: Buffer.from("%PDF-1.7\nsynthetic input"),
  mimetype: "application/pdf",
  originalname: "sample.pdf",
};
const extracted = {
  pageCount: 1,
  pages: [{ pageNumber: 1, text: "Example text" }],
};
const matchedResult = {
  acknowledged: true,
  matchedCount: 1,
  modifiedCount: 1,
  upsertedCount: 0,
  upsertedId: null,
};
let document: InstanceType<typeof DocumentModel>;

beforeEach(() => {
  vi.resetAllMocks();
  vi.spyOn(logger, "error").mockImplementation(() => {});
  document = new DocumentModel({ originalFilename: file.originalname });
  vi.mocked(createProcessingDocument).mockResolvedValue(document);
  vi.mocked(extractPdfText).mockResolvedValue(extracted);
  vi.mocked(saveDocumentPageCount).mockResolvedValue({ ...matchedResult });
  vi.mocked(markDocumentFailed).mockResolvedValue({ ...matchedResult });
});

afterEach(() => {
  vi.restoreAllMocks();
});

describe("processPdfUpload", () => {
  it("rejects missing input without calling extraction", async () => {
    await expect(processPdfUpload(undefined)).rejects.toMatchObject({
      code: "FILE_REQUIRED",
    });

    expect(extractPdfText).not.toHaveBeenCalled();
    expect(createProcessingDocument).not.toHaveBeenCalled();
    expect(markDocumentFailed).not.toHaveBeenCalled();
  });

  it("passes validated bytes to extraction and returns its result", async () => {
    const result = await processPdfUpload(file);

    expect(createProcessingDocument).toHaveBeenCalledExactlyOnceWith(
      file.originalname,
    );
    expect(extractPdfText).toHaveBeenCalledTimes(1);
    expect(extractPdfText).toHaveBeenCalledWith(file.buffer);
    expect(saveDocumentPageCount).toHaveBeenCalledExactlyOnceWith(
      document._id,
      extracted.pageCount,
    );
    expect(
      vi.mocked(createProcessingDocument).mock.invocationCallOrder[0],
    ).toBeLessThan(vi.mocked(extractPdfText).mock.invocationCallOrder[0]);
    expect(vi.mocked(extractPdfText).mock.invocationCallOrder[0]).toBeLessThan(
      vi.mocked(saveDocumentPageCount).mock.invocationCallOrder[0],
    );
    expect(markDocumentFailed).not.toHaveBeenCalled();
    expect(document.status).toBe("processing");
    expect(result).toEqual({
      ...extracted,
      documentId: document._id.toString(),
      status: "processing",
    });
  });

  it.each([
    {
      name: "a non-PDF header",
      input: { ...file, buffer: Buffer.from("plain text") },
    },
    {
      name: "an unsupported MIME type",
      input: { ...file, mimetype: "text/plain" },
    },
  ])("rejects $name before creating metadata", async ({ input }) => {
    await expect(processPdfUpload(input)).rejects.toMatchObject({
      code: "UNSUPPORTED_FILE_TYPE",
    });
    expect(createProcessingDocument).not.toHaveBeenCalled();
    expect(extractPdfText).not.toHaveBeenCalled();
    expect(saveDocumentPageCount).not.toHaveBeenCalled();
    expect(markDocumentFailed).not.toHaveBeenCalled();
  });

  it("does not extract or mark a nonexistent record failed when creation rejects", async () => {
    const failure = new Error("TEST_CREATION_FAILURE");
    vi.mocked(createProcessingDocument).mockRejectedValue(failure);

    await expect(processPdfUpload(file)).rejects.toBe(failure);
    expect(extractPdfText).not.toHaveBeenCalled();
    expect(saveDocumentPageCount).not.toHaveBeenCalled();
    expect(markDocumentFailed).not.toHaveBeenCalled();
  });

  it.each([
    new DocumentValidationError("INVALID_PDF"),
    new TypeError("TEST_UNEXPECTED_EXTRACTION_FAILURE"),
  ])(
    "marks extraction failure as failed and preserves the original $name",
    async (failure) => {
      vi.mocked(extractPdfText).mockRejectedValue(failure);

      await expect(processPdfUpload(file)).rejects.toBe(failure);
      expect(markDocumentFailed).toHaveBeenCalledExactlyOnceWith(document._id);
      expect(saveDocumentPageCount).not.toHaveBeenCalled();
      expect(logger.error).not.toHaveBeenCalled();
    },
  );

  it("marks a document failed when saving its page count rejects", async () => {
    const failure = new Error("TEST_PAGE_COUNT_FAILURE");
    vi.mocked(saveDocumentPageCount).mockRejectedValue(failure);

    await expect(processPdfUpload(file)).rejects.toBe(failure);
    expect(markDocumentFailed).toHaveBeenCalledExactlyOnceWith(document._id);
  });

  it.each([
    {
      name: "no matching document",
      result: { ...matchedResult, matchedCount: 0, modifiedCount: 0 },
    },
    {
      name: "an unacknowledged write",
      result: { ...matchedResult, acknowledged: false },
    },
  ])(
    "fails processing when saving pageCount returns $name",
    async ({ result }) => {
      vi.mocked(saveDocumentPageCount).mockResolvedValue(result);

      await expect(processPdfUpload(file)).rejects.toThrow(
        "Document page count could not be saved.",
      );
      expect(markDocumentFailed).toHaveBeenCalledExactlyOnceWith(document._id);
    },
  );

  it("accepts an acknowledged match even when the page count was unchanged", async () => {
    vi.mocked(saveDocumentPageCount).mockResolvedValue({
      ...matchedResult,
      modifiedCount: 0,
    });

    await expect(processPdfUpload(file)).resolves.toEqual({
      ...extracted,
      documentId: document._id.toString(),
      status: "processing",
    });
    expect(markDocumentFailed).not.toHaveBeenCalled();
  });

  it.each(["rejects", "matches nothing", "is unacknowledged"])(
    "preserves the processing error and logs safely when failure persistence %s",
    async (outcome) => {
      const failure = new TypeError("TEST_PRIVATE_PROCESSING_DETAIL");
      vi.mocked(extractPdfText).mockRejectedValue(failure);
      if (outcome === "rejects") {
        vi.mocked(markDocumentFailed).mockRejectedValue(
          new Error("TEST_PRIVATE_DB_DETAIL"),
        );
      } else {
        vi.mocked(markDocumentFailed).mockResolvedValue({
          ...matchedResult,
          matchedCount: outcome === "matches nothing" ? 0 : 1,
          acknowledged: outcome !== "is unacknowledged",
        });
      }

      await expect(processPdfUpload(file)).rejects.toBe(failure);
      expect(logger.error).toHaveBeenCalledExactlyOnceWith(
        {
          event: "document_failure_status_update_failed",
          documentId: document._id.toString(),
        },
        "Could not record document processing failure",
      );
    },
  );
});
