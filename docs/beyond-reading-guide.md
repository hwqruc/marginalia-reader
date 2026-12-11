# Beyond Reading user guide / 超越阅读使用指南

## 阅读到研究 / From reading to research

| 操作 / Action | 中文 | English |
| --- | --- | --- |
| Capture | 选中文字，点浮层「收集」，选择地图、疑问或证据。按 Q 可直接留下问号。 | Select PDF text, open Capture, then choose Map, Question, or Evidence. Press Q to leave a question immediately. |
| Paper Map | 打开论文地图。可拖动节点、选择学科模板、设置关系或在分屏里点回原文。地图支持 SVG、PNG、Markdown 和 JSON。 | Open Paper Map for the active paper. Move nodes, choose a disciplinary template, link nodes, or jump to evidence from split view. Export SVG, PNG, Markdown, or JSON. |
| Question Bank | 可按文献、项目、类别及状态筛选。问题详情保留自己的解答和单独保存的 AI 回答。再次收集选区时可关联到既有疑问。 | Filter by paper, project, category, or status. Keep your own answers and saved AI answers in separate fields. Attach another selected passage by choosing an existing question when capturing it. |
| Evidence Bank | 先建项目和命题，或把证据暂存到未分类。一个证据可对不同命题承担不同角色。用矩阵比较并导出。 | Create projects and propositions or leave an item unclassified. Link an evidence item to multiple propositions with a role for each. Compare and export from the matrix. |
| Conversions | 地图节点可收为证据或疑问。疑问可转为命题。证据可以引出新疑问。 | Save map nodes as evidence or questions. Turn questions into propositions. Create a question from evidence. |

## AI 发送范围 / AI scope

地图生成前确认 PDF 页码。当前章节使用 PDF 目录，缺少目录时仅分析当前页。整篇分析按本地提取的文字分批。疑问解答使用选区与最近保存的追问，知识缺口分析使用最多 60 个已有疑问。证据分析每次使用当前范围内最多 20 条、有原文的证据。每个任务可在设置中覆盖模型。AI 始终由用户触发，应用显示服务商报告的 Token 数和实际返回的费用字段。

Confirm physical PDF pages before generating a map. The current section uses the PDF outline and falls back to the current page when no outline exists. Whole-paper analysis extracts text locally in batches. Question help uses linked excerpts and recent saved turns. A learning path uses at most 60 recorded questions. Evidence analysis uses at most 20 source-backed entries in the selected scope. Settings can override a model for each task. The interface reports usage and cost when supplied by the provider.

地图引用会与所选页面匹配，失败时标为待核验。引用匹配只说明这段话存在于该页，作者论证和模型推断仍需要阅读者判断。

The map matches quotations against the selected pages and marks failures for review. A matching quotation verifies the passage and location. Readers still evaluate the interpretation and argument.

## 迁移、备份与兼容 / Migration, backup and compatibility

v0.2 首次打开旧库时自动升级至 SQLite schema 3。原高光及批注的 JSON 和坐标保持原样，迁移为有原文的标注补上共用锚点引用。项目、命题、地图、疑问、证据和原文锚点全部进入原有 ZIP 备份。密钥留在钥匙串，本地翻译及 AI 缓存不进入备份。回到 v0.1 时应使用升级前的库或备份。当前版本对印刷页码无自动推断，引用默认注明 PDF 页码。

On first launch v0.2 migrates old libraries to SQLite schema 3. It preserves old annotation JSON and rectangles and adds links to source anchors. Existing ZIP backups include projects, propositions, maps, questions, evidence and their source references. Keys stay in Keychain and the local AI cache is excluded. Use a pre-upgrade library or backup if returning to v0.1. The preview uses physical PDF pages for references when printed page labels are unavailable.
