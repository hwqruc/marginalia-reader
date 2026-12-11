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
- 文献元数据、可新建的多级文件夹、导入到选中文件夹、标签、收藏、中英文界面，以及明亮、护眼和深色主题。

## Beyond Reading · 超越阅读

选中 PDF 原文，在悬浮窗点击「收集」，即可添加为地图节点、疑问或证据。按 **Q** 可在页边留下疑问。

| 论文地图 | 疑问库 | 证据库 |
| --- | --- | --- |
| [界面截图](assets/beyond-paper-map.png) | [界面截图](assets/beyond-question-bank.png) | [界面截图](assets/beyond-evidence-bank.png) |
| 编辑论证节点及关系，回到原文核验。 | 记录尚未理解的问题，保留自己的解答。 | 围绕研究命题组织可以追溯的证据。 |

[查看收集和返回原文演示](assets/beyond-reading-demo.gif) · [使用指南与迁移说明](docs/beyond-reading-guide.md)

## 下载 macOS 版

下载 [Marginalia（Apple 芯片）](https://github.com/hwqruc/marginalia-reader/releases/download/v0.2.0-preview.1/Marginalia-macOS-arm64.zip)，解压后在 Finder 双击 **Marginalia.app**。应用会打开独立窗口，内置本地服务。预览版使用临时签名。如果 macOS 拦截从浏览器下载的应用，首次尝试打开后，可在 **系统设置 → 隐私与安全性 → 仍要打开**中放行。

桌面版文献库保存在 `~/Library/Application Support/Marginalia`。浏览器预览版使用独立目录。可在首次启动桌面版前，将旧文献库备份并恢复到桌面版的数据位置。

## 从源码运行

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

在设置中选择 OpenAI、DeepSeek 或 Kimi，填写该服务商的 API Key。桌面版可将密钥保存在 macOS 钥匙串。自定义服务的地址和模型可以在高级设置中填写。本地 Ollama 可使用 `http://localhost:11434/v1` 和已安装的模型。兼容的云端地址使用 HTTPS。测试连接后，在 PDF 上选中文字即可开始。端到端测试使用模拟模型，实际译文取决于配置的服务。

按 **H** 高光、**N** 创建批注、**Esc** 关闭浮层，按 **Cmd/Ctrl+F** 搜索。双击单词可查看语境释义。

## 数据与隐私

FastAPI 仅监听本机回环地址，使用 `data/` 下的 SQLite 和 PDF 文件夹。React 和 PDF.js 在本机渲染。应用保留原始文件字节，浏览器预览版的密钥保存在会话内存，macOS 桌面版可通过钥匙串持久保存。配置 AI 后，模型请求会向所选服务发送选区、篇名和邻近文本。阅读与标注可离线完成。

```bash
python -m backend.backup save library.zip
python -m backend.backup restore library.zip ./restored-library
```

恢复到新目录，通过 `MARGINALIA_DATA_DIR` 打开。备份包含私人文献及笔记，排除翻译缓存和密钥。

## 路线图

后续包括 OCR、手绘、引文交换、可复用 Prompt、术语库、原生模型适配、多模态解释、更深入的跨文献综合分析和其他平台的桌面封装。详见[实施记录](docs/implementation.md)及[设计规范](docs/design.md)。

[贡献指南](CONTRIBUTING.md) · [安全说明](SECURITY.md) · [MIT 协议](LICENSE)
