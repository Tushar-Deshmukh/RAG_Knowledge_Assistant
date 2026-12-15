# Development plan

Last updated: 2026-12-07.

All eight development milestones belong to Phase 2 of `../MERN_to_AI_Roadmap.pdf`, not to the roadmap's later orchestration/agent phases. Follow `../MASTER_PROMPT.md` in Guided Implementation Mode: explain, design, ask, let the learner implement, review, test, check understanding, and obtain explicit approval before advancing.

## Milestones

| Milestone                        | Deliverables and acceptance criteria                                                                                                                                                                   | Current status                                                                                                                                                  |
| -------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------ | --------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| 1. Fundamentals and architecture | Requirements summary, architecture/data-flow diagrams, proposed structure, initial schema, and plan reviewed; learner can explain the pipeline and approves advancement.                               | Complete; learner explicitly closed this phase on 2026-11-17 after architecture review and conceptual exercises.                                                |
| 2. Repository and foundation     | Establish frontend/backend setup from scratch, validated configuration, environment examples, health endpoint, linting/formatting, and initial passing checks.                                         | Complete; final checks and learner understanding review passed. User explicitly approved phase closure and commit/push on 2026-11-18.                           |
| 3. PDF ingestion                 | Secure upload API, page-aware extraction, persisted document metadata/status, upload interface, and meaningful validation/failure tests.                                                               | Active; upload/extraction and metadata orchestration implemented. Live Atlas persistence verified. Content retention, lifecycle handling, and upload UI remain. |
| 4. Chunking and embeddings       | Configurable chunking/overlap with metadata tests; official Gemini adapter; manageable batches and stored compatible vectors; partial failures considered.                                             | Not started.                                                                                                                                                    |
| 5. Atlas vector retrieval        | Cosine vector index, query embeddings, configurable top-k and document filters, search endpoint, retrieval tests; ANN/ENN and candidate-count understanding.                                           | Not started.                                                                                                                                                    |
| 6. Complete RAG pipeline         | Answer orchestration/API, separated instructions and untrusted evidence, verified citation references, unsupported-answer behavior, provider failure handling, deterministic tests.                    | Not started.                                                                                                                                                    |
| 7. Full React application        | Document dashboard, upload and processing states, multiple-document selection, chat, citations, accessible responsive UI, loading/empty/error states.                                                  | Not started.                                                                                                                                                    |
| 8. Evaluation and optimization   | Small reproducible evaluation dataset/scripts; retrieval relevance, precision/recall, groundedness, correctness, latency and usage reporting; measured chunk/top-k and retrieval strategy comparisons. | Not started.                                                                                                                                                    |

Each milestone also requires reviewed implementation, appropriate security/error handling, applicable passing tests, synchronized documentation, demonstrated understanding, and explicit approval to advance. Generated code alone does not satisfy completion.

## Preservation and cleanup

The user approved the preservation-first cleanup strategy and architecture, then explicitly requested removal of the previous application and a complete scratch repository on 2026-11-17. A fresh external backup was created immediately before cleanup:

`C:\Learning\RAG_Knowledge_Assistant-backup-20261117-163050-e395e7fe`

It contains 134 SHA-256-verified files, including Git history, uncommitted/untracked work, the PDF, prompt, documentation, and ignored environment file. Only `server/node_modules` was excluded. An earlier verified backup also remains at `C:\Learning\RAG_Knowledge_Assistant-backup-20261116-222608-001a63fa`. Backups are for recovery only, not implementation reference.

The requested cleanup moved `server/` (including local dependencies and configuration) and `.gitignore` out of the repository into `C:\Learning\RAG_Knowledge_Assistant-removed-20261117-163050-e395e7fe`. Automatic approval review blocked the original deletion command with the reason "blocked by policy"; the reversible move succeeded instead. Immediately after cleanup, the working tree contained only `docs/`, `MERN_to_AI_Roadmap.pdf`, `README.md`, and `MASTER_PROMPT.md`, plus preserved `.git/`. The learner has since created new workspace manifests and `.gitignore` from scratch during milestone 2. No previous application code is reused.

Prior Git history is preserved. On 2026-11-17 the user authorized committing and pushing this documentation and scratch cleanup, including removal of the previously tracked application files. Future unrelated commits, pushes, deployments, or destructive operations still require explicit permission. Future removals still require the master prompt's approval process.

## Next steps

1. Phase 1 documentation/cleanup publication (`d8979ad`) and Phase 2 foundation publication (`06059a8`) are complete. Continue milestone 3 in Guided Mode, approved on 2026-11-30.
2. Backend scripts, health/404 responses, environment validation/loading, safe error handling, structured logging, and 15 tests are implemented and reviewed. Separate build configuration excludes tests from production output. Root Prettier is configured; learner reports passing format check, tests, typecheck, and build.
3. Milestone 2 is complete: React/Vite/Tailwind foundation is browser-verified by the learner, lint/typechecks/builds and 15 tests pass, and final understanding review is complete. The user explicitly approved the phase-end commit/push on 2026-11-18.
4. Phase 2 publication also removed `MASTER_PROMPT.md` and `MERN_to_AI_Roadmap.pdf` from current tracking while retaining ignored local copies. Start milestone 3 with multipart/file lifecycle concepts, then choose maintained upload/parsing dependencies and implement small reviewed tasks. Preserve page metadata and test validation/failures. Chunking and embeddings belong to milestone 4. Commit/push only at the approved phase-end checkpoint.
5. Resolve implementation choices when needed; verify current external APIs before using them. Do not reuse the removed implementation.

## Verification policy

From 2026-12-04 onward, the assistant owns creating and maintaining test files and automated tests, running relevant checks, and explaining what they verify. Do not assign test writing to the learner or wait for a separate request. Application implementation remains in Guided Mode unless the learner requests otherwise; generated tests do not establish demonstrated understanding.

Use focused, meaningful tests and deterministic mocks for Gemini. Keep live Atlas/Gemini integration checks separate, disclose external dependencies, and avoid unnecessary paid calls. Do not report checks as passed unless they were run.

The backend has 164 passing offline Vitest tests across twenty files as of 2026-12-07. Server tests, typechecking/build, and root lint were independently verified at the response-contract checkpoint. Offline endpoint tests use real Multer and PDF.js with mocked repository writes. Three separately invoked live Atlas integration tests now verify actual upload metadata and failed-status persistence plus rejection before record creation, with cleanup of only this run's test records. Use root `npm run format:check` and workspace checks for the relevant changes. Results from the removed implementation do not validate the new application. Track dependency advisories separately from application test results.

## Remaining work in milestone 3 (2026-12-07)

Live Atlas connection and ingestion persistence checks are complete: three integration tests passed on 2026-12-07, including verification that run-specific records were cleaned up. Remaining work: 2. Decide and implement content retention/handoff for the next milestone: extracted pages currently exist only in memory and the upload response. Persist suitable extracted content or retain the original PDF so later chunking does not depend on the client keeping the response. 3. Finish database lifecycle handling: safe runtime connection/disconnection reporting and orderly HTTP/database shutdown. Record the processing-deadline and interrupted-processing recovery policy; reception timeouts do not stop PDF extraction. 4. Build the minimal React upload interface and API connection, including file selection, progress/loading, processing status, success/error states, and appropriate frontend tests. The full dashboard/chat UI remains milestone 7. 5. Run phase-end checks, synchronize documentation, review learner understanding, and obtain explicit closure/publication approval. Commit/push remains a phase-end action. Chunking and embeddings belong to milestone 4.
