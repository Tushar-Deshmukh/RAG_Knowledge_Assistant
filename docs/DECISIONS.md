# Decisions

Last updated: 2026-11-17. Distinguish the approved target from implementation details still under discussion.

## Approved direction

### Phase 2 closure and local-only references

On 2026-11-18 the learner completed the final understanding review and explicitly approved Phase 2 closure and publication to `origin/main`. The master prompt and roadmap PDF were confirmed present on that remote branch. At the user's request, remove them from current tracking, retain local copies, and ignore their root paths. Earlier commits remain unchanged; this does not purge history. Do not re-add these references. Fresh clones rely on the tracked project docs for scope and continuity; the local reference files are optional additional context there. Subsequent commits/pushes still require authorization.

### Scope and learning workflow

Use Phase 2 of the available `MERN_to_AI_Roadmap.pdf` as the primary project scope and `MASTER_PROMPT.md` as the project's additional requirements and teaching instructions. Multiple-document support is included by the master prompt even though it is a PDF stretch goal. Do not expand into agent frameworks or later roadmap phases.

Default to Guided Implementation Mode. The learner writes application code unless explicitly requesting implementation. Concept checks and explicit milestone advancement are required. On 2026-11-17 the user authorized the project documents, reviewed the architecture, requested scratch-repository corrections, then explicitly closed milestone 1, authorized committing/pushing the documentation and cleanup, and approved beginning milestone 2. This does not authorize generating the entire foundation without guided interaction or authorize future unrelated commits/pushes.

### Preserve before rebuilding

The user approved the preservation-first strategy and frontend/backend architecture, then explicitly requested a complete scratch repository on 2026-11-17. A fresh external backup was verified before moving `server/` and `.gitignore` out of the working tree into a separate external archive. Git history, the PDF, the master prompt, and the documentation are preserved. See `DEVELOPMENT_PLAN.md` for backup and archive details.

Build every application component from scratch without reusing or consulting the previous implementation as reference. Backups are recovery artifacts only. Immediately after cleanup, the working tree contained `docs/`, `MERN_to_AI_Roadmap.pdf`, `README.md`, and `MASTER_PROMPT.md`, plus the hidden `.git/` directory. New application directories and tooling have since been introduced through guided tasks.

### One repository, separate client and server

Use a React/Vite frontend and an Express backend with strict TypeScript. Keep features grouped under documents, retrieval, and chat. Controllers own HTTP, services coordinate business logic, repositories own persistence, and Gemini integration remains isolated. This supports testing and reuse without imposing unnecessary layers.

### Gemini and MongoDB Atlas

Use Gemini as the only AI provider through `@google/genai`, and MongoDB Atlas Vector Search with cosine similarity. Create the integration from scratch; no previous provider adapter or configuration will be reused.

Verify current supported models and SDK configuration before implementation. Prefer 768-dimensional vectors where supported. Use compatible document/query embedding settings; equal dimensionality alone does not establish compatibility. Re-embedding unchanged text is unnecessary work, not inherently corrupting; model/configuration changes may require re-embedding and index changes.

## Initial design established through lessons

### Separate documents and chunks

A document owns file-level metadata and processing state. A chunk owns searchable text, its vector, sequence position, document relationship, and page range. Store text for generation and metadata for citations; vectors cannot reliably reconstruct original text. Keep model/dimension metadata as well, with its placement still open.

Use one-based physical PDF page ranges for citations and zero-based chunk order. These are different coordinate systems. The learner's draft interfaces were reviewed in conversation, not added as application schemas.

### Gate retrieval on completed ingestion

The ingestion service coordinates `processing`, `ready`, and `failed` states. Failed or partially ingested documents must not participate in retrieval. Exact consistency, cleanup, and retry mechanics remain open. Metadata alone will not enforce this rule; the implementation must enforce eligibility.

### Resolve citations from retrieved metadata

Assign source labels server-side and resolve returned labels against the actual retrieved sources. Reject an answer containing an unknown reference; merely removing the label leaves an unverified claim. This was proposed in the lesson and the learner confirmed the reasoning. Valid labels still require claim-support checks; their detailed design is open. A bounded regeneration attempt is optional future work.

### Separate missing evidence from operational errors

Top-k results do not guarantee supporting evidence. Return an explicit insufficient-evidence response when justified by the evidence. Provider/database failures or invalid generated references are operational errors, not proof that a PDF lacks the answer.

## Open proposals and choices

### PDF extraction adapter (2026-12-02)

Use Mozilla PDF.js directly (`pdfjs-dist` 6.5.438, legacy entry) for page-aware extraction on Node 24. Copy incoming bytes into a Uint8Array because the parser may take ownership of its input. Enforce the current 100-page policy before reading text; preserve all physical page numbers, including blank entries, and reject the document only if no page has non-whitespace text. Destroy the loading task in `finally`. Text assembly currently preserves reported line breaks with basic spacing; complex reading order and tables are not reconstructed.

PDF.js ships shared browser/Node type declarations. Full declaration checking failed under the server's original ES2023-only libraries because PDF.js references DOM types. Add DOM/DOM.Iterable declarations to the server tsconfig rather than disabling library checking or adding unsafe type shims. This broadens compile-time ambient types; it does not provide browser APIs in Node. Avoid using browser globals in server code. The browser and Vite-config TypeScript configurations remain separate for their own runtime/module requirements.

The extractor is mounted at POST `/api/documents` through real Multer upload handling, preliminary validation, and the document service. Known PDF.js invalid/password errors map to INVALID_PDF; unexpected failures propagate unchanged. Upload work is limited to two concurrent requests per Node process, with admission before Multer and release after the awaited upload/controller work settles. This initial limit is a conservative setting, not a measured memory guarantee. Tests verify recovery after upload disconnection and retention of a slot while work continues after disconnection.

The HTTP server factory sets a 30-second request reception timeout, a 10-second headers timeout, and a one-second timeout-check interval. Node handles overdue reception with HTTP 408 and connection closure; this transport response does not use the application's JSON error envelope. These limits apply server-wide and cover HTTP reception, not PDF extraction after the body arrives. Timeout enforcement is periodic rather than an exact millisecond deadline. Real-network tests shorten reception limits to verify stalled-upload timeouts and subsequent capacity recovery. A processing deadline, persistence, and upload UI remain to implement.

Foundation choices now implemented: npm workspaces; TypeScript 6.0.3 in the 6.0 patch line to satisfy typescript-eslint support; separate backend build/test-check configurations; separate browser and Node-side client typechecking; Vite build gated by TypeScript checks; Tailwind CSS v4 through its Vite plugin; root Prettier and scoped ESLint rules. React 19/Vite 8 form the minimal frontend. Client/backend HTTP integration remains for a later feature; there is no frontend secret configuration.

- Request-time ingestion was proposed for an initial implementation but has not been finalized; assess timeout implications versus background processing.
- Decide MongoDB driver versus Mongoose, identifier types, maintained PDF and multipart libraries, upload storage/retention, and HTTP client as relevant.
- Finalize runtime validation, response contracts, model/dimension metadata placement, Atlas indexes, chunk sizes/overlap, batching, retries, and timeouts.
- Design supporting-evidence checks and evaluation before claiming groundedness guarantees.
- Handle image-only PDFs clearly; OCR requires a separate scope decision.
- Introduce authentication/access isolation when user accounts are in scope, not as an unapproved expansion now.

### Mongoose for persistence (2026-12-06)

The learner selected Mongoose for document/chunk persistence, replacing the assistant's initial proposal to use the MongoDB driver directly. Use Mongoose models behind repositories, with Zod at HTTP/configuration boundaries. Mongoose uses the MongoDB driver internally; either approach is valid. Atlas vector search remains supported through aggregation. At selection time, the registry reports Mongoose 9.13.2 requiring Node >=20.19.0, compatible with the project's Node 24 runtime. Install Mongoose as a server runtime dependency; its TypeScript types are included. Database connection/model implementation is still pending.

### Persist metadata during extraction (2026-12-06)

After preliminary PDF validation, the upload service creates a processing document, extracts text, and saves pageCount using a processing-only update. Require an acknowledged write and matchedCount one; modifiedCount zero does not imply failure. Extraction or metadata-update errors trigger an attempt to mark the document failed. Preserve the original processing error if recording failure also fails and log only a safe fixed event plus document ID. Successful extraction alone does not mark a document ready. The HTTP response currently still contains extracted pages; durable text retention and subsequent chunking handoff remain open. Endpoint tests isolate repository writes while continuing to use the real extractor; they do not prove live database persistence.

### Retain extracted pages separately (2026-12-07)

Persist extracted pages in document_pages with documentId, physical pageNumber, and text, preserving empty pages and page numbering for later chunking. Declare a compound unique index on documentId and pageNumber so each document may have its own page N but not duplicate page N records. Mongoose validation alone does not enforce uniqueness; verify the built index in live integration checks when persistence is wired. Metadata remains in documents and readiness still requires embeddings in the next milestone. Page insertion and an extraction-completion marker after all pages are saved remain to implement. Bound retained text size and consider partial-write/retry behavior before claiming durable ingestion is complete.
