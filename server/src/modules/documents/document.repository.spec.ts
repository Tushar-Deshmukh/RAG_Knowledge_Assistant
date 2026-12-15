import { Types } from "mongoose";
import { afterEach, describe, expect, it, vi } from "vitest";
import {
  createProcessingDocument,
  markDocumentFailed,
  saveDocumentPageCount,
} from "./document.repository.js";

const { createMock, updateOneMock } = vi.hoisted(() => ({
  createMock: vi.fn(),
  updateOneMock: vi.fn(),
}));

vi.mock("./document.model.js", () => ({
  default: { create: createMock, updateOne: updateOneMock },
}));

afterEach(() => {
  vi.resetAllMocks();
});

describe("markDocumentFailed", () => {
  it.each([
    {
      name: "an eligible processing document",
      matchedCount: 1,
      modifiedCount: 1,
    },
    {
      name: "no eligible processing document",
      matchedCount: 0,
      modifiedCount: 0,
    },
  ])(
    "returns the update result for $name",
    async ({ matchedCount, modifiedCount }) => {
      const documentId = new Types.ObjectId();
      const updateResult = {
        acknowledged: true,
        matchedCount,
        modifiedCount,
        upsertedCount: 0,
        upsertedId: null,
      };
      updateOneMock.mockResolvedValue(updateResult);

      const result = await markDocumentFailed(documentId);

      expect(updateOneMock).toHaveBeenCalledExactlyOnceWith(
        { _id: documentId, status: "processing" },
        { $set: { status: "failed" } },
        { runValidators: true },
      );
      expect(result).toBe(updateResult);
    },
  );

  it("propagates the original failure-status update error", async () => {
    const failure = new Error("TEST_FAILURE_STATUS_UPDATE_ERROR");
    updateOneMock.mockRejectedValue(failure);

    await expect(markDocumentFailed(new Types.ObjectId())).rejects.toBe(
      failure,
    );
    expect(updateOneMock).toHaveBeenCalledTimes(1);
  });
});

describe("saveDocumentPageCount", () => {
  it.each([
    { name: "a changed document", matchedCount: 1, modifiedCount: 1 },
    {
      name: "an unchanged matching document",
      matchedCount: 1,
      modifiedCount: 0,
    },
    { name: "no eligible document", matchedCount: 0, modifiedCount: 0 },
  ])(
    "returns the update result for $name",
    async ({ matchedCount, modifiedCount }) => {
      const documentId = new Types.ObjectId();
      const updateResult = {
        acknowledged: true,
        matchedCount,
        modifiedCount,
        upsertedCount: 0,
        upsertedId: null,
      };
      updateOneMock.mockResolvedValue(updateResult);

      const result = await saveDocumentPageCount(documentId, 3);

      expect(updateOneMock).toHaveBeenCalledExactlyOnceWith(
        { _id: documentId, status: "processing" },
        { $set: { pageCount: 3 } },
        { runValidators: true },
      );
      expect(result).toBe(updateResult);
    },
  );

  it("propagates the original update failure", async () => {
    const failure = new Error("TEST_DATABASE_UPDATE_FAILURE");
    updateOneMock.mockRejectedValue(failure);

    await expect(saveDocumentPageCount(new Types.ObjectId(), 3)).rejects.toBe(
      failure,
    );
    expect(updateOneMock).toHaveBeenCalledTimes(1);
  });
});

describe("createProcessingDocument", () => {
  it("creates processing metadata without pageCount and returns the stored document", async () => {
    const storedDocument = {
      _id: new Types.ObjectId(),
      originalFilename: "sample.pdf",
      status: "processing",
      createdAt: new Date(),
    };
    createMock.mockResolvedValue(storedDocument);

    const result = await createProcessingDocument("sample.pdf");

    expect(createMock).toHaveBeenCalledExactlyOnceWith({
      originalFilename: "sample.pdf",
      status: "processing",
    });
    expect(result).toBe(storedDocument);
  });

  it("propagates the original database failure", async () => {
    const failure = new Error("TEST_DATABASE_WRITE_FAILURE");
    createMock.mockRejectedValue(failure);

    await expect(createProcessingDocument("sample.pdf")).rejects.toBe(failure);
    expect(createMock).toHaveBeenCalledTimes(1);
  });
});
