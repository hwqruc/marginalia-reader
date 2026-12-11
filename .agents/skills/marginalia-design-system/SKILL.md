---
name: marginalia-design-system
description: Design and verify Marginalia reader, library, and reading interactions. Use for changes to the PDF workspace, selection translation, annotations, or application styling.
---

# Marginalia design system

Use the [design specification](../../../docs/design.md) for tokens, alignment, interaction, and verification. Start from the paper and preserve its original layout.

- Pin translation to a real selection. Flip or clamp it within the viewport, cancel obsolete streams, and preserve pinned content during scroll. Keep the selected passage visible whenever space permits.
- Align notes to page coordinates. Flow overlapping notes down the outer margin with a leader and offer a reversible hide action. Keep user notes and generated text distinguishable.
- Prefer typography, paper, and thin rules. Use the colored annotation marks as visual signals and preserve the focus outline.
- Check actual reader screenshots at 1440×1000 and 1280×800, then narrow the viewport. Exercise keyboard and pointer reading, the three themes, and both UI languages. Verify a sample annotation after zooming and reopening.
- Keep live canvas and text layers near the viewport. Check a long PDF with more than one open tab before changing rendering, caching, or scroll restoration.

## Research workspaces

- Place the three module icons in the top bar. Keep capture in the selection toolbar and keep independent workspaces out of the reading gutter.
- Use sage for Paper Map, muted purple for the Question Bank, and warm brown for the Evidence Bank. Use color as a cue alongside readable labels and state.
- Keep author excerpts, AI suggestions, and user interpretation visually separate. An unmatched AI quotation gets a status and no cited page. A linked excerpt opens the PDF and briefly locates the exact span.
- Read [the v0.2 design and architecture](../../../docs/beyond-reading.md) before changing capture, source anchors, or cross-workspace navigation. Reuse the same anchor in conversions.

## Research Intelligence

- Open Copilot on demand and preserve a readable PDF column. The context picker and send confirmation name what will go to the model.
- Use the existing typography, themes, and thin separators on Home, Smart Read and the Inbox. Verified source links show PDF locations, and unmatched quotes use a text status.
- Display generated drafts with clear controls for reviewing, accepting and undoing changes. Keep model status and usage close to the request.
- Use the bundled sample and a mock model for public screenshots. Verify the source jump and acceptance in the running reader.

## Writing Studio

- Keep manuscript typography calm and the original PDF usable in a separate scrolling pane.
- Use an explicit project and scope control for each source list. Keep a structured citation visually distinct from a paragraph evidence link.
- Show original text beside each proposed replacement before allowing it to modify the manuscript. Keep costs, source retrieval and export available without cloud calls where possible.
