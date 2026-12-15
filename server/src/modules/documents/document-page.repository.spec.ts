import { Types } from "mongoose";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { saveDocumentPages } from "./document-page.repository.js";

const { initMock, insertManyMock } = vi.hoisted(() => ({
  initMock: vi.fn(),
  insertManyMock: vi.fn(),
}));

vi.mock("./document-page.model.js", () => ({
  default: { init: initMock, insertMany: insertManyMock },
}));

beforeEach(() => {
  initMock.mockResolvedValue(undefined);
  insertManyMock.mockResolvedValue([]);
});

afterEach(() => {
  vi.resetAllMocks();
});

describe("saveDocumentPages", () => {
  it("preserves supplied page numbers and empty text and returns inserted records", async () => {
    const documentId = new Types.ObjectId();
    const pages = [
      { pageNumber: 6, text: "" },
      { pageNumber: 7, text: "  Page seven\nMore text  " },
    ];
    const storedPages = pages.map((page) => ({
      ...page,
      documentId,
      _id: new Types.ObjectId(),
    }));
    insertManyMock.mockResolvedValue(storedPages);

    const result = await saveDocumentPages(documentId, pages);

    expect(initMock).toHaveBeenCalledTimes(1);
    expect(insertManyMock).toHaveBeenCalledExactlyOnceWith(
      [
        { documentId, pageNumber: 6, text: "" },
        { documentId, pageNumber: 7, text: "  Page seven\nMore text  " },
      ],
      { ordered: true },
    );
    expect(result).toBe(storedPages);
    expect(pages).toEqual([
      { pageNumber: 6, text: "" },
      { pageNumber: 7, text: "  Page seven\nMore text  " },
    ]);
  });

  it("rejects empty input before initializing or writing", async () => {
    await expect(saveDocumentPages(new Types.ObjectId(), [])).rejects.toThrow(
      "Cannot save an empty page collection.",
    );
    expect(initMock).not.toHaveBeenCalled();
    expect(insertManyMock).not.toHaveBeenCalled();
  });

  it("waits for model initialization before insertion", async () => {
    let finishInitialization!: () => void;
    const initialized = new Promise<void>((resolve) => {
      finishInitialization = resolve;
    });
    initMock.mockReturnValue(initialized);
    const task = saveDocumentPages(new Types.ObjectId(), [
      { pageNumber: 1, text: "Page text" },
    ]);

    try {
      await Promise.resolve();
      expect(initMock).toHaveBeenCalledTimes(1);
      expect(insertManyMock).not.toHaveBeenCalled();
    } finally {
      finishInitialization();
      await task;
    }

    expect(insertManyMock).toHaveBeenCalledTimes(1);
  });

  it("propagates initialization failure without inserting pages", async () => {
    const failure = new Error("TEST_INDEX_INITIALIZATION_FAILURE");
    initMock.mockRejectedValue(failure);

    await expect(
      saveDocumentPages(new Types.ObjectId(), [
        { pageNumber: 1, text: "Page text" },
      ]),
    ).rejects.toBe(failure);
    expect(insertManyMock).not.toHaveBeenCalled();
  });

  it("propagates the original insertion failure", async () => {
    const failure = new Error("TEST_PAGE_INSERTION_FAILURE");
    insertManyMock.mockRejectedValue(failure);

    await expect(
      saveDocumentPages(new Types.ObjectId(), [
        { pageNumber: 1, text: "Page text" },
      ]),
    ).rejects.toBe(failure);
    expect(initMock).toHaveBeenCalledTimes(1);
    expect(insertManyMock).toHaveBeenCalledTimes(1);
  });
});
