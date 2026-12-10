# Reader design

Marginalia takes its visual cues from an annotated journal offprint. The paper is framed by a quiet library rail and a gutter that carries ink visibly tied to its source. The document is the visual center. In place of a full-height discussion region, a short dotted leader runs from each quoted line to its note.

| Element | Light palette | Role |
| --- | --- | --- |
| Chrome | `#faf9f6` | Toolbar and tab strip |
| Library | `#f2f1eb` | Navigation surface |
| Desk | `#eae8df` | Scroll background and page margins |
| Ink | `#252a24` | Labels and controls |
| Sage | `#48634f` | Selected document and action accents |
| Rule | `#dedbd1` | Structural divisions |

Use system sans for controls, Georgia or a locally installed serif for the wordmark and annotation headings, and locally installed cursive/Kai faces with an italic serif fallback for note text. The PDF retains its embedded typography. Use 4/8-pixel spacing, thin rules, and restrained 6-pixel radii. Warm and dark themes tint the environment. Preserve an optically bright PDF in light mode and use a legible canvas transform in dark mode.

```text
 Wordmark                open paper tabs                         language · settings
 ┌ Library ┐  ┌ Document outline   page / pages     fit    search    margins ┐
 │ Search  │  │                                                              │
 │ Reading │  │            ┌ original PDF page ┐                              │
 │ Papers  │  │            │   highlighted ────┼── marginal note              │
 │         │  │            │   selection       │                              │
 │ Import  │  │            │       ↳ translation popover                     │
 └─────────┘  └────────────┴───────────────────┴──────────────────────────────┘
                         local status · document progress
```

The library rail collapses and becomes an overlay on narrow screens. The document outline, search form, and settings are on-demand. Use subtle state changes and a visible keyboard focus ring. Keep primary controls reachable without hover. On narrow screens the margin moves below the page, retaining page association.

Commit selection after pointer release or keyboard selection, debounce outbound work, and fit the popover above or below the selection. Pinning keeps the current capture through scrolling and selection changes. Escape closes overlays. Confirm the contrast, scaling, clipping, note collision, and inactive or error states in the live app. Use actual PDF coordinate conversion and cap canvas pixel cost independent of zoom.

[High-fidelity prototype](reader-prototype.html)
