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
