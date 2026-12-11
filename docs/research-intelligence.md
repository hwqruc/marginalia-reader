# Research Intelligence

## Plan and acceptance

1. Add the official OAuth desktop flow and a Responses API adapter. Test the account and allowance gates separately from regular BYOK. Never reuse other applications' credentials.
2. Add database migration 4 for Copilot sessions and the Review Inbox. Preserve the shared PDF anchors and v0.2 entry points. Audit undo and the effect of accepting duplicate suggestions.
3. Add a single on-demand Copilot panel, an explicit context selector, sourced answers, Smart Read and the proposal review loop.
4. Add Home, first-run walkthrough, help, declarative Reading Skills and the Idea Studio preview.
5. Exercise the ordinary reader and the AI flow through a provider fixture, native package and migrated database. Update bilingual documentation and publish a preview.

## Interaction design

Home uses the paper palette, a single primary continue-reading action, a short quick-start list and two quiet columns for recent papers and research work. The app shell remains recognizable. AI opens in a right-hand reading companion with scope controls, a conversation thread and a composer. Document analysis exposes its scope before starting. The Inbox makes candidate, source, provenance and action visible in one place. It uses the same sage and warm-gray borders as the library.

```text
Marginalia  Home   [Open paper tabs]                     Map  Questions  Evidence  Inbox  AI  Settings
─────────────────────────────────────────────────────────────────────────────────────────────────────
[PDF reader and notes]                                             Research Copilot  [Close]
                                                                    [Current page ×] [Scope]
                                                                    Verified passage → PDF p. 2
                                                                    [Question / /skill] [Send]

Smart Read   [Purpose] [Pages] [Output language] [Skills]         [Run]
Review Inbox [Paper] [Target]                                   [Accept selected]
             Suggestion title                Verified excerpt → [Edit] [Accept] [Dismiss]
```

## Boundaries

Sources are local material prepared by an explicit allowlisted context operation. The model can return Markdown and typed proposals. Only local reviewing code writes them into knowledge records. No path, executable tool, arbitrary HTTP target, SQL or command can be selected by a model. Verified PDF references match a supplied excerpt and keep the original PDF page. Knowledge workspace edits are made only on a user action. OAuth goes to OpenAI's public documented endpoints. Plan calls require verified identity plus granted scope, send `store: false`, and remain distinct from BYOK.
