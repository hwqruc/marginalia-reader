<p align="center"><img src="assets/marginalia.svg" width="72" alt="Marginalia 是本地优先的学术研究工作台，连接阅读、思考、证据与写作。PDF、草稿、证据和笔记保存在你的 Mac 上。阅读、写作、引用和导出都可以离线完成。

# Marginalia

**从灵感萌芽，到一篇值得读的论文。**

[English](README.md) · [中文使用指南](docs/guide.zh-CN.md) · [版本发布](https://github.com/hwqruc/marginalia-reader/releases)

Marginalia 是本地优先的学术阅读工作台。你可以阅读和标注 PDF、提出疑问，并围绕自己的研究命题整理证据。文献库、笔记和研究记录保存在你的 Mac 上。离线时可以阅读和手动整理，需要 AI 协助时再连接模型。

**[下载 Apple Silicon 预览版](https://github.com/hwqruc/marginalia-reader/releases/download/v0.5.0-preview.1/Marginalia-macOS-arm64.zip)** · macOS 13 或更新版本

### 30 秒开始

1. 解压，将 **Marginalia.app** 拖到「应用程序」。升级时先退出 Marginalia，然后在 Finder 中替换应用，保留原有文献库。
2. 打开 Marginalia。用「首次阅读引导」打开内置示例《Reading as a Method》，也可以拖入自己的 PDF。
3. 划选原文可触发翻译或添加页边笔记。要试用「智能阅读」，先在「设置」里连接一个模型。

![Marginalia 首页](assets/research-home.png)

[首次阅读引导](assets/research-quick-start.png)

### 科研工作流

```mermaid
flowchart LR
    A[导入 PDF] --> B[阅读与批注]
    B --> C[研究助手与智能阅读]
    C --> D[AI 审核收件箱]
    D --> E[论文地图 · 疑问库 · 证据库]
    E --> F[灵感工作室]
```

![实际运行的智能阅读与 AI 审核收件箱](assets/research-intelligence-demo.gif)

| 功能 | 可做什么 |
| --- | --- |
| [PDF 阅读器](assets/reader-desktop.png) | 划选原文触发悬浮翻译，添加高光和带原文位置的页边批注。 |
| [研究助手](assets/research-copilot.png) | 围绕你选择的上下文连续追问，在本地保留会话，并跳到已核验的原文。 |
| [智能阅读](assets/research-smart-read.png) | 按阅读目的选择产物，检查和编辑结构化总结，再把要保留的建议送审。 |
| [论文地图](assets/beyond-paper-map.png) | 用图梳理论点、方法和发现，将审核通过的 AI 节点加入地图。 |
| [疑问库](assets/beyond-question-bank.png) | 保存关联原文的问题，审核 AI 建议，自行决定疑问是否已解决。 |
| [证据库](assets/beyond-evidence-bank.png) | 按研究命题整理支持、反驳和限定性证据。 |
| [AI 审核收件箱](assets/research-inbox.png) | 编辑、接受、合并、延后或拒绝建议，撤销支持撤回的收录。 |
| [阅读技能](assets/research-skills.png) | 使用内置或自定义的阅读指令，导入和导出自定义配置。 |
| [灵感工作室](assets/research-ideas.png) | 编辑研究想法，保留与已有研究记录的关联。 |

### 从灵感到论文

1. 记录灵感，并将它转为研究项目。
2. 添加已有论文或导入 PDF，在「写作工作室」边写边读。
3. 输入 **@** 插入引用，将已核验的证据关联到段落，再导出 Word 或 Markdown。

| 工作区 | 能完成什么 |
| --- | --- |
| [研究工作台](assets/writing-project.png) | 维护项目文献关联、文档、研究记忆和决策日志。 |
| [写作工作室](assets/writing-split.png) | 与原 PDF 分屏写作，自动保存、比较版本并导出。 |
| [证据关联写作](assets/writing-evidence.png) | 将证据库条目关联到段落，回到 PDF 原文核对。 |
| [局部审阅](assets/writing-review.png) | 审阅选中的正文，确认后应用修改建议。 |

![Marginalia 中从灵感到导出草稿的演示](assets/writing-demo.gif)

[写作与引用指南](docs/writing-guide.zh-CN.md) · [迁移与测试说明](docs/implementation.md)

### 连接模型

在「设置」里使用 macOS 应用的 **Continue with ChatGPT**，或配置自己的 API Key。软件分别显示账号身份和订阅额度授权。OpenAI 授予额度权限后，应用才会尝试使用对应模型。API 接入支持 OpenAI、DeepSeek、Kimi、通义千问、豆包、兼容接口和本地 Ollama。研究助手和智能阅读可在同一个提供商下选用不同模型。详见[模型配置、用量与隐私](docs/guide.zh-CN.md#模型配置与-chatgpt)。

### 从源码运行

安装 Python 3.11 或更新版本，以及可运行项目构建的 Node.js。

```sh
python3 -m venv .venv
source .venv/bin/activate
python -m pip install -r backend/requirements.txt
npm --prefix frontend ci
npm --prefix frontend run build
python scripts/start.py
```

浏览器打开 `http://127.0.0.1:8765`。下载版 Mac 应用会自行启动本地服务。源码的浏览器模式可用 API Key 和手动阅读功能，官方 ChatGPT 登录需要 macOS 应用的钥匙串组件。

### 快捷键与本地数据

选中文字后按 **Q**，可打开疑问收录。其他阅读控制可在工具栏和应用内「帮助」查看。升级时保留 `~/Library/Application Support/Marginalia`，也可先在设置里导出一份备份。AI 请求会把界面显示的上下文发送给已配置的服务。备份不包含账号令牌或保存在 macOS 钥匙串中的 API Key。

项目使用 React、TypeScript、PDF.js，以及本机 FastAPI 服务、SQLite 和 PDF 文件。参见[架构、备份与迁移](docs/guide.zh-CN.md#数据备份与架构)、[预览限制及路线图](docs/guide.zh-CN.md#路线图)、[贡献指南](CONTRIBUTING.md)和[安全反馈](SECURITY.md)。采用 [MIT 许可证](LICENSE)。
