import { randomUUID } from "node:crypto";
import { once } from "node:events";
import mongoose from "mongoose";
import request from "supertest";
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { connectDatabase, disconnectDatabase } from "../../config/database.js";
import { parseEnv } from "../../config/env.js";
import { createHttpServer } from "../../server.js";
import DocumentModel from "./document.model.js";
import { createTestPdf } from "./pdf.fixture.js";

// This file runs only through the explicit integration configuration. It uses
// real HTTP, Multer, PDF.js, services, repositories, and MongoDB without mocks.
const config = parseEnv(process.env);
const integrationDbName = config.MONGODB_DB_NAME + "_integration";
const runId = randomUUID();
const filenames = {
  valid: "integration-" + runId + "-valid.pdf",
  corrupt: "integration-" + runId + "-corrupt.pdf",
  unsupported: "integration-" + runId + "-unsupported.pdf",
};
let server: ReturnType<typeof createHttpServer>;

beforeAll(async () => {
  try {
    await connectDatabase(config.MONGODB_URI, integrationDbName);
  } catch {
    throw new Error(
      "Integration database connection failed; connection details omitted.",
    );
  }
  server = createHttpServer();
  server.listen(0, "127.0.0.1");
  await once(server, "listening");
});

afterAll(async () => {
  try {
    if (server?.listening) {
      await new Promise<void>((resolve, reject) => {
        server.close((error) => (error ? reject(error) : resolve()));
      });
    }
  } finally {
    try {
      if (
        mongoose.connection.readyState === 1 &&
        mongoose.connection.name === integrationDbName
      ) {
        // Find only this run's UUID-tagged records, then delete those exact IDs.
        // Never drop a database/collection or delete unrelated records.
        const records = await DocumentModel.find({
          originalFilename: { $in: Object.values(filenames) },
        })
          .select("_id")
          .lean();
        if (records.length > 0) {
          const result = await DocumentModel.deleteMany({
            _id: { $in: records.map((record) => record._id) },
          });
          expect(result.deletedCount).toBe(records.length);
        }
        expect(
          await DocumentModel.countDocuments({
            originalFilename: { $in: Object.values(filenames) },
          }),
        ).toBe(0);
      }
    } finally {
      await disconnectDatabase();
    }
  }
});

describe("real document persistence", () => {
  it("persists a valid upload's ID, processing status, filename, page count, and creation date", async () => {
    const response = await request(server)
      .post("/api/documents")
      .attach("file", createTestPdf(["First page", "", "Third page"]), {
        filename: filenames.valid,
        contentType: "application/pdf",
      });

    expect(response.status).toBe(200);
    expect(response.body).toEqual({
      data: {
        documentId: expect.stringMatching(/^[a-f0-9]{24}$/),
        status: "processing",
        pageCount: 3,
        pages: [
          { pageNumber: 1, text: "First page" },
          { pageNumber: 2, text: "" },
          { pageNumber: 3, text: "Third page" },
        ],
      },
    });

    const stored = await DocumentModel.findById(
      response.body.data.documentId,
    ).lean();
    expect(stored).not.toBeNull();
    expect(stored).toMatchObject({
      originalFilename: filenames.valid,
      status: "processing",
      pageCount: 3,
      createdAt: expect.any(Date),
    });
    expect(stored?._id.toString()).toBe(response.body.data.documentId);
  });

  it("persists failed status when a PDF-looking upload cannot be extracted", async () => {
    const response = await request(server)
      .post("/api/documents")
      .attach("file", Buffer.from("%PDF-1.7\nbroken PDF structure"), {
        filename: filenames.corrupt,
        contentType: "application/pdf",
      });

    expect(response.status).toBe(422);
    expect(response.body).toEqual({
      error: { code: "INVALID_PDF", message: "The PDF could not be read." },
    });
    const stored = await DocumentModel.findOne({
      originalFilename: filenames.corrupt,
    }).lean();
    expect(stored).toMatchObject({
      status: "failed",
      createdAt: expect.any(Date),
    });
    expect(stored?.pageCount).toBeUndefined();
  });

  it("does not create metadata for bytes rejected by preliminary validation", async () => {
    const response = await request(server)
      .post("/api/documents")
      .attach("file", Buffer.from("Not a PDF"), {
        filename: filenames.unsupported,
        contentType: "application/pdf",
      });

    expect(response.status).toBe(415);
    expect(response.body.error.code).toBe("UNSUPPORTED_FILE_TYPE");
    expect(
      await DocumentModel.countDocuments({
        originalFilename: filenames.unsupported,
      }),
    ).toBe(0);
  });
});
