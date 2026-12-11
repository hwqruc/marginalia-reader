# Research and Writing Studio

[简体中文](writing-guide.zh-CN.md) · [Reader and model setup](guide.md)

## From idea to a draft

Open **Idea Studio**, record an idea and choose **Create research project**. A project can also start directly from the Research Studio icon. The original idea remains in Idea Studio. The new project inherits its context, any source paper and linked knowledge records. One PDF can belong to multiple projects.

In the project Library, import a PDF or switch to **All library papers** and add one. Removing a project membership leaves the PDF and annotations in the main library. Use **New document** to start with IMRaD, social science, a proposal, a literature review, a thesis outline or a blank document. Drafts save as you edit. Project and document selection are remembered locally.

## Writing with sources

- The research drawer contains the project library, existing evidence, notes and local usage. **Read PDF** opens the original reader beside the draft. Adjust its width with the PDF control.
- Type **@** or choose **Insert citation** to search and select source papers. Add a locator, prefix or suffix if needed. The bibliography updates from the structured references in the document. Click a citation to edit it. Delete it like other inline content.
- The bibliography selector changes citation style locally. This preview bundles APA 7, GB/T 7714 (2015), Chicago author–date, IEEE, Harvard and MLA. Choose **Paper details** in the original reader to fill missing author or year. Corporate or unparsed author names are retained as entered.
- Put the caret in a paragraph and select **Link to paragraph** in the Evidence tab. The link is stored separately from the citation. Click an evidence source to open the original page. **Find evidence for this paragraph** ranks known evidence and searches indexed PDF highlights and evidence excerpts. Check the original source before using it.
- Show the outline to navigate headings and placeholders or save a named version. A restore saves a snapshot of the current draft. In **Research context**, maintain the project question, design and confirmed findings and record decisions and alternatives.

## AI use and spending

Select the exact text in Writing Studio, then choose **Writing review**. Select a purpose and optionally include the project's short context. Click **Request review** and compare the original, proposed replacement and reason. Apply or reject the proposal. An edited original invalidates a stale proposal. A configured AI provider is required for this action.

The usage tab shows local request counts, cache hits and reported tokens. Cost appears only when the provider supplies it. Set daily and monthly request limits, a monthly per-project request limit, a per-request character cap and concurrent request limit. A repeat served by the cache uses zero provider requests. Marginalia does not automatically change from ChatGPT plan usage to an API key. Use the official ChatGPT usage control for your plan.

## Export, backups and compatibility

Export native **Word** or **Markdown** from the draft. Word retains headings, paragraphs, lists, supported figures and tables, and rendered citation text. Formulas export as editable LaTeX text in Word. Include evidence notes only when needed. This release offers general writing templates. Check formatting against your target venue before submission.

Export an app ZIP backup from Settings. Mac data is stored at `~/Library/Application Support/Marginalia`. Replacing the app migrates the library to SQLite schema 5. Existing PDFs, anchors and research data retain their IDs. If rolling back the binary, restore a backup made before upgrading into a separate directory.

## Roadmap

Planned areas include freeform Idea Canvas, annotated span-level evidence links, full-document and semantic retrieval, network literature search, CSL imports and Zotero round-tripping, publication templates and native Word equations and footnotes. Preview review works on one selection at a time. Persistent tracked changes, project-scoped Research Skills and currency budgets from configurable rate cards remain future work.
