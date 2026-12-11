[简体中文](README.zh-CN.md)

<img src="assets/marginalia.svg" width="54" alt="Marginalia logo">

# Marginalia

**Read deeply. Think freely.**

A local-first, bilingual academic PDF reader. Select a passage to translate it in place, highlight the original, and write your thoughts in the margin.

![Marginalia running with its original reading guide](assets/reader-desktop.png)

## Current preview

- Batch or drag-and-drop PDF import, hash-based deduplication, tabs, document outlines, in-paper search, zoom, and saved reading pages.
- Selection-triggered translation with nearby context, streamed responses, a local cache, cancellation, and a floating panel you can pin, move, and resize.
- Five highlight colors, underlining, page-linked Markdown notes, and Markdown export. Save AI output with its own attribution.
- Metadata editing, nested folders, importing directly into folders, tags, favorites, English and Simplified Chinese, and light, warm, and dark themes.

## Beyond Reading

Use **Capture** on a PDF selection to add a source to a map, a question, or evidence. Press **Q** to leave a question in the margin.

| Paper Map | Question Bank | Evidence Bank |
| --- | --- | --- |
| [Screenshot](assets/beyond-paper-map.png) | [Screenshot](assets/beyond-question-bank.png) | [Screenshot](assets/beyond-evidence-bank.png) |
| Edit argument nodes and relationships, then check the original passage. | Track what you want to understand and retain your own answers. | Organize source-backed evidence around research propositions. |

[Watch the capture and source-jump demo](assets/beyond-reading-demo.gif) · [User guide and migration notes](docs/beyond-reading-guide.md)

## Download for Mac

Download [Marginalia for Apple silicon](https://github.com/hwqruc/marginalia-reader/releases/download/v0.2.0-preview.1/Marginalia-macOS-arm64.zip), unzip it, and double-click **Marginalia.app** in Finder. The app bundles its local service and opens its own window. The preview is ad-hoc signed. If macOS blocks it after download, use **System Settings → Privacy & Security → Open Anyway** after the first launch attempt.

The desktop library lives in `~/Library/Application Support/Marginalia`. The original browser preview uses its own data directory. To move an existing library, create a backup and restore it to the desktop data directory before the first launch.

## Run from source

Install Node.js 22.13+ and Python 3.11+.

```bash
git clone https://github.com/hwqruc/marginalia-reader.git
cd marginalia-reader
python3 -m venv .venv
source .venv/bin/activate
python -m pip install -r backend/requirements.txt
npm --prefix frontend ci
npm --prefix frontend run build
python scripts/start.py
```

On Windows PowerShell, create the environment with `py -3 -m venv .venv` and activate it with `.venv\Scripts\Activate.ps1`. Then run the same installation and build commands. Open [http://127.0.0.1:8765](http://127.0.0.1:8765).

## Translation

Open Settings, choose OpenAI, DeepSeek, or Kimi, and fill in the provider’s API key. The desktop app can save it in macOS Keychain. Custom services can still supply an endpoint and model in Advanced settings. For local Ollama use `http://localhost:11434/v1` and an installed model. OpenAI-compatible cloud endpoints use HTTPS. Test the connection, then select text in the PDF. The mock provider was verified end to end. Live model quality depends on your configured provider.

Press **H** for a highlight, **N** for a note, **Esc** to close an overlay, and **Cmd/Ctrl+F** to search. Double-click a word for a contextual definition.

## Local data

The loopback FastAPI service uses SQLite and a PDF directory under `data/`. React and PDF.js render on the device. The app keeps original PDF bytes. The browser preview keeps keys in server memory. The macOS app can persist keys in Keychain. Once AI is configured, a request sends the selection, paper title, and nearby text to your chosen provider. Reading and annotating work offline.

```bash
python -m backend.backup save library.zip
python -m backend.backup restore library.zip ./restored-library
```

Restore to a new directory and use `MARGINALIA_DATA_DIR` to open it. The archive contains private library material and excludes the translation cache and key.

## Roadmap

On the roadmap are OCR, freehand ink, citation exchange, reusable prompts and glossaries, native provider profiles, multimodal analysis, deeper cross-paper synthesis, and desktop packaging for more platforms. See [implementation notes](docs/implementation.md) and the [design specification](docs/design.md).

[Contributing](CONTRIBUTING.md) · [Security](SECURITY.md) · [MIT License](LICENSE)
