import { Types } from "mongoose";
import { describe, expect, it } from "vitest";
import DocumentModel from "./document.model.js";

describe("DocumentModel", () => {
  it("defaults new documents to processing with an ObjectId and creation date", async () => {
    const document = new DocumentModel({ originalFilename: "sample.pdf" });

    await expect(document.validate()).resolves.toBeUndefined();
    expect(document.status).toBe("processing");
    expect(document.pageCount).toBeUndefined();
    expect(document._id).toBeInstanceOf(Types.ObjectId);
    expect(document.createdAt).toBeInstanceOf(Date);
    expect(Number.isNaN(document.createdAt.getTime())).toBe(false);
  });

  it("trims surrounding whitespace from the original filename", async () => {
    const document = new DocumentModel({ originalFilename: "  sample.pdf  " });

    await expect(document.validate()).resolves.toBeUndefined();
    expect(document.originalFilename).toBe("sample.pdf");
  });

  it.each([undefined, "", "   "])(
    "rejects missing or blank filename %s",
    async (originalFilename) => {
      const document = new DocumentModel({ originalFilename });

      await expect(document.validate()).rejects.toHaveProperty(
        "errors.originalFilename",
      );
    },
  );

  it.each(["processing", "ready", "failed"])(
    "accepts lifecycle status %s",
    async (status) => {
      const document = new DocumentModel({
        originalFilename: "sample.pdf",
        status,
      });

      await expect(document.validate()).resolves.toBeUndefined();
      expect(document.status).toBe(status);
    },
  );

  it.each(["complete", "", null])(
    "rejects an invalid explicit status %s",
    async (status) => {
      const document = new DocumentModel({
        originalFilename: "sample.pdf",
        status,
      });

      await expect(document.validate()).rejects.toHaveProperty("errors.status");
    },
  );

  it.each([1, 100])(
    "accepts positive integer page count %s",
    async (pageCount) => {
      const document = new DocumentModel({
        originalFilename: "sample.pdf",
        pageCount,
      });

      await expect(document.validate()).resolves.toBeUndefined();
      expect(document.pageCount).toBe(pageCount);
    },
  );

  it.each([0, -1, 1.5])("rejects invalid page count %s", async (pageCount) => {
    const document = new DocumentModel({
      originalFilename: "sample.pdf",
      pageCount,
    });

    await expect(document.validate()).rejects.toHaveProperty(
      "errors.pageCount",
    );
  });
});
