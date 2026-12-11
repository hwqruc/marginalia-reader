# Contributing

Read [AGENTS.md](AGENTS.md) and the [reader design](docs/design.md). Keep user PDFs, notes and secrets out of commits. Use original or redistributable fixtures.

After setup, run `npm --prefix frontend run lint`, `npm --prefix frontend test`, `npm --prefix frontend run build`, and `python -m pytest tests`. Install Chromium with `cd frontend && npx playwright install chromium` before running `npm --prefix frontend run e2e` from the repository root.

The [GitHub Actions workflow source](docs/github-actions-ci.yml) covers lint, type checking, frontend and backend tests, production build, npm audit and Chromium. Installing it under `.github/workflows/` requires repository workflow write access.

For writing changes, use a test-only library, exercise the complete Playwright writing workflow, and inspect the exported DOCX. Keep private manuscript text, Word exports and model responses out of commits. Bundled citation files carry their own [attribution](frontend/src/studio/csl/NOTICE.md).
