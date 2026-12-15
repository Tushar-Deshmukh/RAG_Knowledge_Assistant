import { afterEach, describe, expect, it, vi } from "vitest";
import { extractPdfText } from "./pdf-extraction.service.js";

const { getDocumentMock } = vi.hoisted(() => ({
  getDocumentMock: vi.fn(),
}));

vi.mock("pdfjs-dist/legacy/build/pdf.mjs", async (importOriginal) => {
  const actual =
    await importOriginal<typeof import("pdfjs-dist/legacy/build/pdf.mjs")>();

  return {
    ...actual,
    getDocument: getDocumentMock,
  };
});

afterEach(() => {
  getDocumentMock.mockReset();
});

describe("PDF extraction lifecycle", () => {
  it("preserves unexpected loading errors and releases resources", async () => {
    const failure = new TypeError("Unexpected internal failure");
    const destroy = vi.fn().mockResolvedValue(undefined);

    getDocumentMock.mockReturnValue({
      promise: Promise.reject(failure),
      destroy,
    });

    await expect(extractPdfText(Buffer.from("test bytes"))).rejects.toBe(
      failure,
    );

    expect(destroy).toHaveBeenCalledTimes(1);
  });

  it("preserves unexpected page-reading errors and releases resources", async () => {
    const failure = new TypeError("Unexpected page-reading failure");
    const destroy = vi.fn().mockResolvedValue(undefined);
    const getTextContent = vi.fn().mockRejectedValue(failure);
    const getPage = vi.fn().mockResolvedValue({ getTextContent });

    getDocumentMock.mockReturnValue({
      promise: Promise.resolve({
        numPages: 1,
        getPage,
      }),
      destroy,
    });

    await expect(extractPdfText(Buffer.from("test bytes"))).rejects.toBe(
      failure,
    );

    expect(getPage).toHaveBeenCalledWith(1);
    expect(getTextContent).toHaveBeenCalledTimes(1);
    expect(destroy).toHaveBeenCalledTimes(1);
  });
});
