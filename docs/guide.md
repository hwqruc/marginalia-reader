# Marginalia user guide

[Writing Studio guide](writing-guide.md)

[简体中文](guide.zh-CN.md) · [Project home](../README.md)

## Getting started

Download the [Apple Silicon preview](https://github.com/hwqruc/marginalia-reader/releases/download/v0.5.0-preview.1/Marginalia-macOS-arm64.zip), unzip it and drag Marginalia into Applications. This preview uses an ad hoc signature. macOS may ask you to confirm the first launch under **System Settings → Privacy & Security**. Open the app, follow **First reading walkthrough** in Home or import a PDF. Select text to translate, highlight or attach a note. Press **Q** with a selection to capture a question. Use in-app Help to reopen the guide.

## AI configuration and ChatGPT

- Use **Settings → Continue with ChatGPT** in the Mac app. Authorize in the system browser, then return to Marginalia. Confirm both account and plan allowance status. If models are available, pick an ID returned by discovery. Manage usage or sign out from the same settings.
- You can instead choose a provider and supply its API key. For many providers their default endpoint is already filled. A model or deployment ID and a provider-specific endpoint may be required. For Qwen use your workspace's OpenAI-compatible endpoint. For Doubao use the model or endpoint ID supported by your Ark account. In custom mode, enter a compatible endpoint. For Ollama run it locally and select an installed model.
- The task model fields inherit the default when left blank. Provider pricing and usage apply to BYOK. Review the selected model and input scope before sending long papers. Token counts appear when the provider reports them.
- ChatGPT sign-in uses OpenAI's documented dynamic client, PKCE, account scope and separate direct usage permission. The app uses the public Responses API only after the allowance gate. Its desktop helper stores session credentials in Keychain. Private web sessions, ChatGPT history and ChatGPT memory are outside this integration. This preview verified local protocol behavior with mock responses. A signed-in account with real allowance remains necessary to verify live model calls. [OpenAI developer integration](https://developers.openai.com/cookbook/articles/sign-in-with-chatgpt) · [Allowance and eligible plans](https://help.openai.com/en/articles/20001542-using-your-chatgpt-plan-in-other-apps-and-sites)

## Copilot and Smart Read

**Copilot** opens from the toolbar, or from a passage's capture menu. Review the context picker, enter a question and send it. Select a page, section, paper, metadata or authorized research records as needed. The scope picker lists selected papers and any included project. Recent messages are included only when you enable conversation history for the request. Resize or dismiss the panel to make more room for the PDF. Follow verified source links back to their PDF locations. Use the response's capture control to send a draft to the Inbox.

**Smart Read** starts from Home, the reader toolbar or Copilot. Choose the reading purpose, paper scope, language and outputs. Review the page scope and model in the confirmation, then run the analysis. Long papers are split into batches. Within the current analysis screen you can stop and resume the unfinished batches. Review and edit the results. Use **Queue draft and suggestions** only when ready to review the draft and its suggestions in the Inbox. Quotes use physical PDF page numbers, with a review status where the supplied text cannot be matched. If a scanned PDF yields no selectable text, use a text-layer copy or narrow the scope to a selectable passage.

## Research workspace and reviews

Keep notes, map nodes, questions and evidence tied to source passages. Evidence can be organized around a research claim with supporting, opposing or qualifying roles. To use an AI draft, edit and accept it in **AI Review Inbox**, merge an applicable duplicate, or defer or reject it. A draft becomes a knowledge item after acceptance. Review the relation and destination before accepting. Undo is available for supported acceptances while their entries are still unchanged. Use **Idea Studio** for early ideas and link related summaries or research records.

## Reading Skills

Open **Reading Skills** from Home. Choose a built-in profile in Copilot or Smart Read, or create a personal profile with instructions and scope. Export and import shareable custom configurations as files. Inspect instructions and chosen context before using an imported profile. Skills configure analysis and scope. Their instructions cannot execute arbitrary code or access other files.

## Data, backups and architecture

Marginalia stores original PDFs and SQLite under `~/Library/Application Support/Marginalia` in the Mac app. App replacement leaves this separate folder in place. Version 0.3 upgrades existing SQLite schemas in place, retaining annotations and source anchors. Export a ZIP in Settings before upgrading if you want a standalone copy. Review the restore confirmation before restoring to an existing library. Backups include research records and AI drafts. Credentials stay separate. If rolling back the app, use a pre-upgrade backup with the old release.

PDF.js renders the paper in the React/TypeScript app. The native AppKit shell uses WKWebView and starts a packaged FastAPI service on loopback. SQLite stores research data and the desktop helper talks to Keychain. User-authorized text and records may go to the configured model. Original PDFs, private notes and conversation data are stored locally, with any selected excerpts subject to provider handling. [Technical design](research-intelligence.md) · [Verification notes](implementation.md)

## Troubleshooting

- If ChatGPT sign-in closes without access, check the account and allowance indicators. Reconnect and confirm the allowance step if your plan supports it. The BYOK provider option is available in Settings.
- If BYOK fails, check the provider, base URL, model ID and API key, then retry on selected text.
- For slow or costly full-paper runs, start with a smaller scope or use a lighter model.
- If a suggested reference cannot be verified, confirm it against the PDF before accepting.
- Report a reproducible problem with the sample document, app version and macOS version. [GitHub issues](https://github.com/hwqruc/marginalia-reader/issues/new/choose)

## Roadmap

This preview includes a user-scoped set of context reads and reviewable writes. Broader model-directed search tools, automatic relation and layout improvements across batches, question clustering and learning paths, corpus-wide evidence search and research workflow extensions are follow-up work. Resume across app restarts, broader platform builds and live authentication coverage also remain open.
