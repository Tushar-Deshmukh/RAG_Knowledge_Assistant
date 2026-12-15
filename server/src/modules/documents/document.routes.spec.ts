import { afterEach, describe, expect, it, vi } from "vitest";
import request from "supertest";
import createApp from "../../app.js";
import { logger } from "../../common/logging/logger.js";
import { createTestPdf } from "./pdf.fixture.js";
import { MAX_UPLOAD_BYTES } from "./upload.middleware.js";
import { MAX_PDF_PAGES } from "./pdf-extraction.service.js";

vi.mock("./document.repository.js", async () => {
  const { createDocumentRepositoryFixture } =
    await import("./document-repository.fixture.js");
  return createDocumentRepositoryFixture();
});

afterEach(() => {
  vi.restoreAllMocks();
});

describe("POST /api/documents", () => {
  it("rejects two files in one request", async () => {
    vi.spyOn(logger, "error").mockImplementation(() => {});
    const pdf = createTestPdf(["Document text"]);

    const response = await request(createApp())
      .post("/api/documents")
      .attach("file", pdf, {
        filename: "first.pdf",
        contentType: "application/pdf",
      })
      .attach("file", pdf, {
        filename: "second.pdf",
        contentType: "application/pdf",
      });

    expect(response.status).toBe(400);
    expect(response.headers["content-type"]).toContain("application/json");
    expect(response.body).toEqual({
      error: { code: "LIMIT_FILE_COUNT", message: "Invalid upload request." },
    });
  });

  it("rejects a file under an unexpected field name", async () => {
    vi.spyOn(logger, "error").mockImplementation(() => {});

    const response = await request(createApp())
      .post("/api/documents")
      .attach("document", createTestPdf(["Document text"]), {
        filename: "sample.pdf",
        contentType: "application/pdf",
      });

    expect(response.status).toBe(400);
    expect(response.headers["content-type"]).toContain("application/json");
    expect(response.body).toEqual({
      error: {
        code: "LIMIT_UNEXPECTED_FILE",
        message: "Invalid upload request.",
      },
    });
  });

  it("rejects additional text fields", async () => {
    vi.spyOn(logger, "error").mockImplementation(() => {});

    const response = await request(createApp())
      .post("/api/documents")
      .field("title", "Example")
      .attach("file", createTestPdf(["Document text"]), {
        filename: "sample.pdf",
        contentType: "application/pdf",
      });

    expect(response.status).toBe(400);
    expect(response.headers["content-type"]).toContain("application/json");
    expect(response.body).toEqual({
      error: { code: "LIMIT_FIELD_COUNT", message: "Invalid upload request." },
    });
  });

  it.each([
    {
      name: "a valid PDF with an unsupported MIME type",
      bytes: createTestPdf(["Document text"]),
      contentType: "text/plain",
    },
    {
      name: "an empty file",
      bytes: Buffer.alloc(0),
      contentType: "application/pdf",
    },
    {
      name: "a truncated PDF header",
      bytes: Buffer.from("%PD"),
      contentType: "application/pdf",
    },
  ])("rejects $name", async ({ bytes, contentType }) => {
    vi.spyOn(logger, "error").mockImplementation(() => {});

    const response = await request(createApp())
      .post("/api/documents")
      .attach("file", bytes, { filename: "sample.pdf", contentType });

    expect(response.status).toBe(415);
    expect(response.headers["content-type"]).toContain("application/json");
    expect(response.body).toEqual({
      error: {
        code: "UNSUPPORTED_FILE_TYPE",
        message: "Only PDF files are supported.",
      },
    });
  });

  it.each([
    { name: "blank pages", texts: ["", ""] },
    { name: "whitespace-only pages", texts: ["   ", " "] },
  ])("rejects a PDF containing only $name", async ({ texts }) => {
    vi.spyOn(logger, "error").mockImplementation(() => {});

    const response = await request(createApp())
      .post("/api/documents")
      .attach("file", createTestPdf(texts), {
        filename: "sample.pdf",
        contentType: "application/pdf",
      });

    expect(response.status).toBe(422);
    expect(response.headers["content-type"]).toContain("application/json");
    expect(response.body).toEqual({
      error: {
        code: "PDF_TEXT_UNAVAILABLE",
        message: "The PDF contains no extractable text.",
      },
    });
  });

  it("rejects a PDF one page above the page-count limit", async () => {
    vi.spyOn(logger, "error").mockImplementation(() => {});
    const texts = Array<string>(MAX_PDF_PAGES + 1).fill("Document text");

    const response = await request(createApp())
      .post("/api/documents")
      .attach("file", createTestPdf(texts), {
        filename: "sample.pdf",
        contentType: "application/pdf",
      });

    expect(response.status).toBe(422);
    expect(response.headers["content-type"]).toContain("application/json");
    expect(response.body).toEqual({
      error: {
        code: "PDF_PAGE_LIMIT_EXCEEDED",
        message: "The PDF exceeds the allowed page count.",
      },
    });
  });

  it("accepts a PDF exactly at the page-count limit", async () => {
    const texts = Array<string>(MAX_PDF_PAGES).fill("Document text");

    const response = await request(createApp())
      .post("/api/documents")
      .attach("file", createTestPdf(texts), {
        filename: "sample.pdf",
        contentType: "application/pdf",
      });

    expect(response.status).toBe(200);
    expect(response.headers["content-type"]).toContain("application/json");
    expect(response.body).toEqual({
      data: {
        pageCount: MAX_PDF_PAGES,
        documentId: expect.stringMatching(/^[a-f0-9]{24}$/),
        status: "processing",
        pages: texts.map((text, index) => ({ pageNumber: index + 1, text })),
      },
    });
  });

  it("accepts text only on page three without renumbering it", async () => {
    const response = await request(createApp())
      .post("/api/documents")
      .attach("file", createTestPdf(["", "", "Third page"]), {
        filename: "sample.pdf",
        contentType: "application/pdf",
      });

    expect(response.status).toBe(200);
    expect(response.headers["content-type"]).toContain("application/json");
    expect(response.body).toEqual({
      data: {
        pageCount: 3,
        documentId: expect.stringMatching(/^[a-f0-9]{24}$/),
        status: "processing",
        pages: [
          { pageNumber: 1, text: "" },
          { pageNumber: 2, text: "" },
          { pageNumber: 3, text: "Third page" },
        ],
      },
    });
  });

  it("extracts text from a valid PDF and preserves physical page numbers", async () => {
    const app = createApp();
    const pdf = createTestPdf(["First page", "", "Third page"]);

    const response = await request(app)
      .post("/api/documents")
      .attach("file", pdf, {
        filename: "sample.pdf",
        contentType: "application/pdf",
      });

    expect(response.status).toBe(200);
    expect(response.headers["content-type"]).toContain("application/json");
    expect(response.body).toEqual({
      data: {
        pageCount: 3,
        documentId: expect.stringMatching(/^[a-f0-9]{24}$/),
        status: "processing",
        pages: [
          { pageNumber: 1, text: "First page" },
          { pageNumber: 2, text: "" },
          { pageNumber: 3, text: "Third page" },
        ],
      },
    });
  });

  it("rejects an upload one byte above the file-size limit", async () => {
    vi.spyOn(logger, "error").mockImplementation(() => {});
    const app = createApp();
    const oversizedFile = Buffer.alloc(MAX_UPLOAD_BYTES + 1);

    const response = await request(app)
      .post("/api/documents")
      .attach("file", oversizedFile, {
        filename: "oversized.pdf",
        contentType: "application/pdf",
      });

    expect(response.status).toBe(413);
    expect(response.headers["content-type"]).toContain("application/json");
    expect(response.body).toEqual({
      error: {
        code: "LIMIT_FILE_SIZE",
        message: "Uploaded file exceeds the allowed size.",
      },
    });
  });

  it("rejects a request without a file", async () => {
    vi.spyOn(logger, "error").mockImplementation(() => {});
    const app = createApp();

    const response = await request(app).post("/api/documents");

    expect(response.status).toBe(400);
    expect(response.headers["content-type"]).toContain("application/json");
    expect(response.body).toEqual({
      error: {
        code: "FILE_REQUIRED",
        message: "Upload a PDF using the 'file' field.",
      },
    });
  });

  it("rejects non-PDF bytes declared as a PDF", async () => {
    vi.spyOn(logger, "error").mockImplementation(() => {});
    const app = createApp();

    const response = await request(app)
      .post("/api/documents")
      .attach("file", Buffer.from("This is plain text."), {
        filename: "sample.pdf",
        contentType: "application/pdf",
      });

    expect(response.status).toBe(415);
    expect(response.headers["content-type"]).toContain("application/json");
    expect(response.body).toEqual({
      error: {
        code: "UNSUPPORTED_FILE_TYPE",
        message: "Only PDF files are supported.",
      },
    });
  });

  it("rejects a PDF-looking file with an unreadable structure", async () => {
    vi.spyOn(logger, "error").mockImplementation(() => {});
    const app = createApp();

    const response = await request(app)
      .post("/api/documents")
      .attach("file", Buffer.from("%PDF-1.7\nbroken PDF structure"), {
        filename: "sample.pdf",
        contentType: "application/pdf",
      });

    expect(response.status).toBe(422);
    expect(response.headers["content-type"]).toContain("application/json");
    expect(response.body).toEqual({
      error: {
        code: "INVALID_PDF",
        message: "The PDF could not be read.",
      },
    });
  });
});
