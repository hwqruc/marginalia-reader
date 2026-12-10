[English](README.md)

<img src="assets/marginalia.svg" width="54" alt="Marginalia 标识">

# Marginalia

**Read deeply. Think freely.**

一款本地优先的双语学术 PDF 阅读器。选中文字即可在原文旁翻译、标记重点并写下自己的思考。

![Marginalia 实际运行截图，阅读原创示例文献](assets/reader-desktop.png)

## 当前预览

- 拖拽和批量导入、按哈希去重、多标签页、PDF 目录、文内搜索、缩放和阅读页码恢复。
- 选区触发上下文翻译，支持流式输出、本地缓存和取消。悬浮窗可固定、拖动、缩放。
- 五色高光、下划线、与原文关联的 Markdown 页边笔记。支持导出 Markdown，并标记保存下来的 AI 内容。
- 文献元数据、分类、标签、收藏、中英文界面，以及明亮、护眼和深色主题。

## 本地运行

准备 Node.js 22.13+ 和 Python 3.11+。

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

在 Windows PowerShell 下，用 `py -3 -m venv .venv` 创建虚拟环境，用 `.venv\Scripts\Activate.ps1` 激活，再执行其余安装和构建命令。打开 [http://127.0.0.1:8765](http://127.0.0.1:8765)。

## 翻译

在设置里填写兼容 Chat Completions 的基础地址、模型 ID，以及服务商要求的会话密钥。本地 Ollama 可使用 `http://localhost:11434/v1` 和已安装的模型。兼容的云端地址使用 HTTPS。测试连接后，在 PDF 上选中文字即可开始。端到端测试使用模拟模型，实际译文取决于配置的服务。

按 **H** 高光、**N** 创建批注、**Esc** 关闭浮层，按 **Cmd/Ctrl+F** 搜索。双击单词可查看语境释义。

## 数据与隐私

FastAPI 仅监听本机回环地址，使用 `data/` 下的 SQLite 和 PDF 文件夹。React 和 PDF.js 在本机渲染。应用保留原始文件字节，密钥只存于本次服务器会话的内存。配置 AI 后，模型请求会向所选服务发送选区、篇名和邻近文本。阅读与标注可离线完成。

```bash
python -m backend.backup save library.zip
python -m backend.backup restore library.zip ./restored-library
```

恢复到新目录，通过 `MARGINALIA_DATA_DIR` 打开。备份包含私人文献及笔记，排除翻译缓存和密钥。

## 路线图

后续包括 OCR、手绘、引文交换、可复用 Prompt、术语库、原生模型适配、多模态解释、研究工作台和桌面封装。详见[实施记录](docs/implementation.md)及[设计规范](docs/design.md)。

[贡献指南](CONTRIBUTING.md) · [安全说明](SECURITY.md) · [MIT 协议](LICENSE)
