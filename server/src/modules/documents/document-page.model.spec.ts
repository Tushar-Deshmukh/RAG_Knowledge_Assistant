import { Types } from "mongoose";
import { describe, expect, it } from "vitest";
import DocumentPageModel from "./document-page.model.js";

describe("DocumentPageModel", () => {
  it.each([1, 7])("accepts physical page number %s", async (pageNumber) => {
    const documentId = new Types.ObjectId();
    const page = new DocumentPageModel({
      documentId,
      pageNumber,
      text: "Page text",
    });

    await expect(page.validate()).resolves.toBeUndefined();
    expect(page.documentId.equals(documentId)).toBe(true);
    expect(page.pageNumber).toBe(pageNumber);
    expect(page.text).toBe("Page text");
  });

  it.each([undefined, null, "not-an-object-id"])(
    "rejects a missing or invalid document ID %s",
    async (documentId) => {
      const page = new DocumentPageModel({
        documentId,
        pageNumber: 1,
        text: "Page text",
      });

      await expect(page.validate()).rejects.toHaveProperty("errors.documentId");
    },
  );

  it.each([undefined, null, 0, -1, 1.5])(
    "rejects a missing or invalid page number %s",
    async (pageNumber) => {
      const page = new DocumentPageModel({
        documentId: new Types.ObjectId(),
        pageNumber,
      });

      await expect(page.validate()).rejects.toHaveProperty("errors.pageNumber");
    },
  );

  it("defaults absent text to an empty string", async () => {
    const page = new DocumentPageModel({
      documentId: new Types.ObjectId(),
      pageNumber: 2,
    });

    await expect(page.validate()).resolves.toBeUndefined();
    expect(page.text).toBe("");
  });

  it("accepts an explicitly empty page without changing its page number", async () => {
    const page = new DocumentPageModel({
      documentId: new Types.ObjectId(),
      pageNumber: 2,
      text: "",
    });

    await expect(page.validate()).resolves.toBeUndefined();
    expect(page.pageNumber).toBe(2);
    expect(page.text).toBe("");
  });

  it("preserves supplied text including whitespace and line breaks", async () => {
    const text = "  First line\nSecond line  ";
    const page = new DocumentPageModel({
      documentId: new Types.ObjectId(),
      pageNumber: 1,
      text,
    });

    await expect(page.validate()).resolves.toBeUndefined();
    expect(page.text).toBe(text);
  });
});
