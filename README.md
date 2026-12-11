<p align="center"><img src="assets/marginalia.svg" width="72" alt="Marginalia is a local-first academic research workspace that connects reading, thinking, evidence, and writing. PDFs, drafts, sources and notes live on your Mac. Reading, writing, citation formatting and export work offline.

# Marginalia

**From a spark of thought to a paper worth reading.**

[简体中文](README.zh-CN.md) · [User guide](docs/guide.md) · [Releases](https://github.com/hwqruc/marginalia-reader/releases)

Marginalia is a local-first research workspace for annotating PDFs, asking questions about papers and organizing evidence. Your library, notes and research workspace live on your Mac. Use the reader and manual knowledge tools offline, or connect an AI provider when you want help.

**[Download the Apple Silicon preview](https://github.com/hwqruc/marginalia-reader/releases/download/v0.5.0-preview.1/Marginalia-macOS-arm64.zip)** · macOS 13 or later

### Start in 30 seconds

1. Unzip the download and drag **Marginalia.app** into **Applications**. When upgrading, quit Marginalia and replace the app in Finder. Keep the local library.
2. Open Marginalia. Choose **First reading walkthrough**, open the included *Reading as a Method* PDF, or drag in a PDF.
3. Select text to translate or add a margin note. Open **Settings** to configure a model and try **Smart Read**.

![Marginalia Home](assets/research-home.png)

[First reading walkthrough](assets/research-quick-start.png)

### Research workflow

```mermaid
flowchart LR
    A[Import PDF] --> B[Read and annotate]
    B --> C[Copilot and Smart Read]
    C --> D[AI Review Inbox]
    D --> E[Paper Map · Question Bank · Evidence Bank]
    E --> F[Idea Studio]
```

![Smart Read and the AI Review Inbox in the running app](assets/research-intelligence-demo.gif)

| Feature | What you can do |
| --- | --- |
| [PDF reader](assets/reader-desktop.png) | Select a passage for inline translation, highlights and anchored margin notes. |
| [Research Copilot](assets/research-copilot.png) | Ask follow-up questions with the context you select. Save conversations locally and jump to verified PDF passages. |
| [Smart Read](assets/research-smart-read.png) | Pick a reading purpose and output. Review and edit a structured summary, then queue the suggestions you want to keep. |
| [Paper Map](assets/beyond-paper-map.png) | Trace claims, methods and findings in a graph. Add AI-suggested nodes after review. |
| [Question Bank](assets/beyond-question-bank.png) | Keep questions linked to source passages. Review AI suggestions and decide when a question is resolved. |
| [Evidence Bank](assets/beyond-evidence-bank.png) | Organize supporting, opposing or qualifying excerpts around research claims. |
| [AI Review Inbox](assets/research-inbox.png) | Edit, accept, merge, defer or reject proposed entries. Undo supported acceptances. |
| [Reading Skills](assets/research-skills.png) | Apply built-in or personal reading instructions. Import and export custom profiles. |
| [Idea Studio](assets/research-ideas.png) | Develop editable idea notes and keep related research records together. |

### From Idea to Paper

1. Record an idea and turn it into a research project.
2. Add existing papers or import PDFs. Open **Writing Studio** to draft with a PDF alongside.
3. Type **@** to cite a paper, link verified evidence to a paragraph, and export a Word or Markdown draft.

| Workspace | What you can do |
| --- | --- |
| [Research Studio](assets/writing-project.png) | Manage shared paper memberships, documents, project context and decisions. |
| [Writing Studio](assets/writing-split.png) | Draft next to the original PDF reader, autosave, compare versions and export. |
| [Evidence-linked writing](assets/writing-evidence.png) | Link Evidence Bank entries to paragraphs and return to the PDF source. |
| [Scoped review](assets/writing-review.png) | Review selected text and approve a proposed replacement before applying it. |

![From idea to an exported draft in Marginalia](assets/writing-demo.gif)

[Writing and citation guide](docs/writing-guide.md) · [Migration and test notes](docs/implementation.md)

### Connect a model

In **Settings**, choose **Continue with ChatGPT** in the macOS app or enter a provider API key. Account sign-in and permission to use ChatGPT plan allowance are shown separately. The app can request models under your plan after OpenAI grants the relevant permission. For BYOK, choose OpenAI, DeepSeek, Kimi, Qwen, Doubao, a custom compatible API or local Ollama. Copilot and Smart Read can use separate model IDs for the selected provider. See [AI setup, usage and privacy](docs/guide.md#ai-configuration-and-chatgpt).

### Install from source

With Python 3.11+ and a supported Node.js release installed:

```sh
python3 -m venv .venv
source .venv/bin/activate
python -m pip install -r backend/requirements.txt
npm --prefix frontend ci
npm --prefix frontend run build
python scripts/start.py
```

Open `http://127.0.0.1:8765`. The downloadable Mac app runs the local service itself. The source browser build supports BYOK and manual reading. The macOS Keychain helper is required for official ChatGPT sign-in.

### Shortcuts and local data

Press **Q** with selected text to capture a question. Use the reader toolbar and the in-app **Help** for available reader controls. Keep the app’s library in `~/Library/Application Support/Marginalia` when upgrading. Export a backup from Settings before upgrading if you want to keep a separate copy. AI requests send the shown context to the configured provider. Account tokens and any provider key saved in Keychain are excluded from library backups.

The app uses React, TypeScript and PDF.js over a loopback FastAPI service with SQLite and local PDF files. Learn about [architecture, backups and migration](docs/guide.md#data-backups-and-architecture), [preview limitations and roadmap](docs/guide.md#roadmap), [contributing](CONTRIBUTING.md) and [security reporting](SECURITY.md). Released under the [MIT License](LICENSE).
