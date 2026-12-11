# Beyond Reading implementation

## Delivery order

1. Extend SQLite with shared source anchors, knowledge entries, and typed relationships. Verify migration and backups.
2. Connect PDF selection and existing annotations to quick capture. Build the question list and page-margin markers with backlinks to the exact selection.
3. Build the paper-scoped argument canvas, editing tools, templates, evidence verification, and export.
4. Build the project and proposition views, evidence matrix, linked evidence roles, and exports.
5. Exercise the four cross-module workflows against the original sample PDF, then package and release an Apple silicon preview.

## Data and decisions

Paper identifiers are SHA-256 hashes of immutable source files. A source anchor combines that hash, a physical PDF page, normalized quotation and page-relative rectangles. The stored raw selected text, nearby context and optional translation remain available to every referencing entry. A known physical page remains distinct from an optional printed page label. Annotation migrations link old rows to the new anchor without rewriting their stored JSON or rectangles. Knowledge entries can reference multiple anchors. A directed relationship carries its own meaning, such as whether evidence challenges one proposition and supports another. Deleting an entry cascades its relationship rows and leaves its anchors and other entries available.

Use the existing SQLite connection, native package and PDF text layer. Use bounded library queries and explicit entry writes. No knowledge workspace sends data until the user asks for analysis. Paper Map verifies output quotations against the requested local pages before adding verified backlinks. Unknown or unmatched text has no source link. AI output is distinguishable from author evidence and user text.

## Interface

[High-fidelity prototype](beyond-reading-prototype.html)

A three-icon workspace switch sits beside the settings control. Capture is one additional action in the existing selection surface. Each workspace has different information structure: the map uses a light ruled canvas and a source inspector, questions use a concise queue with an editable detail region, and evidence uses a claim list, relationship groups and a matrix. Use sage #48634f, violet #786587 and ochre #8a6845 as navigational accents. Keep stable focus, visible non-shortcut controls, and one-click return to the source. On narrow screens, the argument inspector stacks and evidence tables scroll within the workspace.
