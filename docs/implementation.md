# Implementation and handoff

- Phase 0 delivered the independent Git repository, design skill, project guidance and high-fidelity HTML prototype.
- Phase 1 delivered the real local reader, with a four-page original PDF containing a two-column page and differently sized pages.
- The preview also includes tab management, contextual caching and cancellation, in-paper search, metadata editing, per-paper Markdown export and backup/restore.
- Verified before preview: production build and typechecking, ESLint, four unit tests, five backend tests, and three Chrome end-to-end tests. The model calls in these checks used a local mock or an in-process transport.
- The current release strategy is a preview of the core reading loop. The camera-ready demo, comprehensive PDF compatibility and performance measurements, broader platform checks, and later research features remain open.

## Decisions

React state and the native browser edit controls keep the first version small. FastAPI serves the app and SQLite from loopback. PDF.js draws the original document with on-demand canvases and selectable text layers. Annotation rectangles use page-relative coordinates. AI calls use an OpenAI-compatible server adapter and session-memory credentials. The original sample document and mark are redistributable under the repository license.

## macOS preview

The desktop bundle uses a native AppKit window with WKWebView, a bundled Python/FastAPI worker, an authenticated loopback connection started on demand, and macOS Keychain for opt-in credential persistence. It requires no separately installed browser server, Node, or Python. The desktop library uses the application-support directory. The source browser preview can still run independently. See `scripts/build-macos.sh` for the local Apple silicon build and ad-hoc signing steps.

## Beyond Reading preview

Schema 3 adds shared source anchors and three research workspaces. [Architecture and implementation plan](beyond-reading.md) · [Usage and migration](beyond-reading-guide.md).

The web regression suite exercises real PDF selection, the capture menu, a margin question, cross-module anchor reuse, map relationships and history, PNG/SVG/Markdown/JSON and CSV downloads, reload, and existing reading workflows. Mocked AI checks cover valid and invalid map quotations, preserving edited nodes, question explanations, and linked evidence analysis. Backend tests cover preserving annotation JSON during migration, multi-paper sources, role-specific relationships, and backup restore. The published screenshots were captured at 1280 × 800 from the original redistributable reading guide and test entries created in the application.

The preview identifies sources with physical PDF page numbers. Automatic printed-page recognition, merging long-paper map batches into a single global argument, and quality testing across production model credentials remain follow-up work. AI cost is displayed only when returned alongside usage by the provider.

## Research Intelligence preview

Schema 4 adds local sessions, summaries, skills and ideas, plus an Inbox with duplicate fingerprints and reversible review transactions. Accepted records keep shared PDF anchors. The model sees the allowed context packet and returns text or validated structured proposals. The application applies knowledge mutations only through explicit review actions. Smart Read splits long PDFs and can continue unfinished batches while the analysis is open.

Verification used the original sample and a local mock provider. The browser suite covers scope confirmation, a linked Copilot citation back to the PDF, math rendering, conversation and idea persistence, Smart Read result generation, Inbox acceptance and undo, and the previous import, annotation, and knowledge workflows. Backend verification includes signed OAuth identity and PKCE with mocked upstream responses, scope gating and model filtering, backup, migration, and review transactions. The live ChatGPT browser and provider responses require an eligible account and are open acceptance items. The npm security check reports four low-severity math-renderer advisories and no moderate, high or critical findings.

The reusable [Actions workflow source](github-actions-ci.yml) is included in the repository. The publishing credential has repository access without workflow write permission, so hosted activation is pending.

The signed Apple Silicon ZIP was unpacked and launched in WKWebView. The packaged reader rendered the sample PDF and its text layer and opened the three knowledge workspaces. An isolated v0.2 library migrated from schema 3 to 4 and retained both sample annotations.

The [English](guide.md) and [中文](guide.zh-CN.md) user guides cover usage, migration, and known limits.

## From Idea to Paper preview

[Workspace design](writing-design.md) · [Writing guide](writing-guide.md) · [中文指南](writing-guide.zh-CN.md)

Schema 5 adds project membership, ProseMirror JSON drafts, version snapshots, an FTS5 index over existing source excerpts, and a local usage ledger. The migration reused the original reading and knowledge IDs. An isolated v0.3 library moved from schema 4 to 5 and retained both sample annotations. The signed Apple Silicon ZIP was unpacked and opened in WKWebView. The packaged build rendered the sample PDF, opened the inherited workspaces and loaded Research Studio.

ESLint, the production build and TypeScript checks passed. The final checks passed 4 frontend unit tests, 13 backend tests and 8 Chrome end-to-end scenarios. The writing scenario created an idea and project, opened the original PDF in split view, added a citation, switched to IEEE without an AI call, linked an evidence entry, reopened the manuscript, requested a local mock review of the selected text, accepted it and exported Word. The DOCX XML was checked for the manuscript, citation and bibliography, then the document was opened and visually checked through LibreOffice. This scenario used only redistributable sample data.

The backend checks cover shared PDF membership, stable annotations, FTS source retrieval, stale revision rejection, snapshot restore, cached translation, blocked oversized AI requests and mock ChatGPT plan permission. Hosted GitHub Actions activation remains pending workflow write access. Real ChatGPT account authorization, full-length multilingual manuscript performance and additional platform packaging have separate acceptance work.
