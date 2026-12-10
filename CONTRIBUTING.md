# Contributing

Read [AGENTS.md](AGENTS.md) and the [reader design](docs/design.md). Keep user PDFs, notes and secrets out of commits. Use original or redistributable fixtures.

After setup, run `npm --prefix frontend run lint`, `npm --prefix frontend test`, `npm --prefix frontend run build`, and `python -m pytest tests`. Install Chromium with `cd frontend && npx playwright install chromium` before running `npm --prefix frontend run e2e` from the repository root.
