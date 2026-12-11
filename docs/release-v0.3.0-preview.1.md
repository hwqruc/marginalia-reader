# Marginalia v0.3.0 Preview 1 · Research Intelligence

From reading papers to thinking with them.

## What's new

- Research Copilot answers questions with the context you choose. Verified citations return to the PDF and conversations stay in your library.
- Smart Read creates editable summaries and suggestions in one workflow. Review the draft in the AI Review Inbox before adding it to your research workspace.
- Home, Quick Start, in-app help, configurable Reading Skills and a basic Idea Studio.
- The Mac app offers official ChatGPT sign-in with a separate allowance permission. Existing API key and local Ollama options remain available.

## Install or upgrade

Download `Marginalia-macOS-arm64.zip` for an Apple Silicon Mac with macOS 13 or later. Unzip, quit any running copy, and drag the app into Applications. Choose **Replace** if Finder asks. Export a backup in Settings if you want a separate copy of the library, then retain the library in `~/Library/Application Support/Marginalia`. The desktop app starts its bundled service when opened.

The preview uses an ad hoc signature. If macOS asks for approval on first launch, review the app in **System Settings → Privacy & Security**. This package was tested on Apple Silicon. Additional platforms have no verified package in this release.

## Verification and preview scope

Core research flows and scoped AI requests were tested with a local mock. The official ChatGPT flow has local protocol coverage, including signed identity validation, denial without plan permission and filtering the discovered model list. A user's real ChatGPT authorization and plan inference have yet to be verified. Smart Read can resume unfinished batches within a running analysis screen. Broader model-directed retrieval and knowledge module automation are on the roadmap.

[Guide](https://github.com/hwqruc/marginalia-reader/blob/main/docs/guide.md) · [中文指南](https://github.com/hwqruc/marginalia-reader/blob/main/docs/guide.zh-CN.md) · [Feedback](https://github.com/hwqruc/marginalia-reader/issues/new/choose)

## 中文更新摘要

新增研究助手、智能阅读、AI 审核收件箱、首页与阅读指南，并提供阅读技能和灵感工作室基础版。macOS 应用加入官方 ChatGPT 登录入口，账号与订阅额度分别授权。升级时可直接替换应用，保留已有文献库。真实账号权限和额度调用仍待登录验证。
