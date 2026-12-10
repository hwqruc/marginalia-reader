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
- Metadata editing, collections, tags, favorites, English and Simplified Chinese, and light, warm, and dark themes.

## Run locally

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

Open Settings and enter a Chat Completions-compatible base URL, model ID, and a session API key if required. For local Ollama use `http://localhost:11434/v1` and an installed model. OpenAI-compatible cloud endpoints use HTTPS. Test the connection, then select text in the PDF. The mock provider was verified end to end. Live model quality depends on your configured provider.

Press **H** for a highlight, **N** for a note, **Esc** to close an overlay, and **Cmd/Ctrl+F** to search. Double-click a word for a contextual definition.

## Local data

The loopback FastAPI service uses SQLite and a PDF directory under `data/`. React and PDF.js render on the device. The app keeps original PDF bytes and stores the API key in server memory. Once AI is configured, a request sends the selection, paper title, and nearby text to your chosen provider. Reading and annotating work offline.

```bash
python -m backend.backup save library.zip
python -m backend.backup restore library.zip ./restored-library
```

Restore to a new directory and use `MARGINALIA_DATA_DIR` to open it. The archive contains private library material and excludes the translation cache and key.

## Roadmap

On the roadmap are OCR, freehand ink, citation exchange, reusable prompts and glossaries, native provider profiles, multimodal analysis, a research workspace, and desktop packaging. See [implementation notes](docs/implementation.md) and the [design specification](docs/design.md).

[Contributing](CONTRIBUTING.md) · [Security](SECURITY.md) · [MIT License](LICENSE)
