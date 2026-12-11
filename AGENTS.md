# Marginalia

Marginalia is a bilingual, local-first academic reader. Preserve document layout and surface AI tools at the moment of selection. Read `.agents/skills/marginalia-design-system/SKILL.md` for UI changes.

- `frontend/src/` contains React UI, localization, PDF.js integration and browser interaction code. `backend/` owns the localhost API, SQLite, PDF files and the model adapter. Keep HTTP and persistence details outside UI components.
- Store anchors in page coordinates with the exact passage. Store PDF bytes without modification and deduplicate by SHA-256. Do not add remote fonts, external analytics, hosted services, or AI transmissions outside a configured action. Never commit keys, private files, databases, or caches.
- Use available design, PDF, Playwright and secure coding skills for their relevant stages. Record missing skills and use practical substitutes.
- Run lint, typechecking, unit, backend and Playwright tests. Visually inspect the real app and verify default, narrow, and dark layouts. Never substitute invented test outcomes or add inactive controls.
- Keep the paper visually dominant. Avoid persistent chat, unrelated cards, marketing layouts, and large visual effects.
- Keep the two READMEs aligned. Update `docs/implementation.md` with evidence of completed milestones, pending work, and architecture decisions.

For Beyond Reading changes, consult `docs/beyond-reading.md` and `docs/beyond-reading-guide.md`. SQLite schema 3 shares source anchors across annotations, maps, questions, and evidence. Preserve explicit evidence roles per proposition. When adding an AI action, keep it user-triggered, scope its input, and validate quotations before offering a page backlink.
