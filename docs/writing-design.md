# From Idea to Paper design

The existing knowledge project is the identity of a research project. Schema 5 adds a project profile, paper and knowledge memberships, structured documents, named snapshots and an AI usage ledger. PDFs and anchors retain their existing identities. Each saved editor document uses ProseMirror JSON with stable paragraph and heading IDs. Citation nodes reference papers, while paragraph evidence links reference accepted Evidence Bank entries. Snapshot restoration preserves the current revision before replacing it.

The workspace opens from Home or the top toolbar. The desktop layout puts projects, document list and outline on the left, a typographic editor in the middle, and the source drawer and original PDF reader on the right. On a narrow screen the drawer or PDF takes over the reading pane. The selected text review opens in the drawer and shows original and proposed text before applying any change.

```text
┌ Project / document ──────────── [Focus] [Library] [Export] ┐
│ Documents │                 Draft             │ Library  │
│ Outline   │ Title                             │ Research │
│ Versions  │ Heading                           │ evidence │
│           │ Paragraph and citation            │ PDF pane │
└───────────┴───────────────────────────────────┴──────────┘
```

CSL and export run locally. Related evidence lookup searches local project evidence and notes. The model receives only the explicitly requested writing selection and optional core context. Completion caching and the usage ledger are shared with existing reading tools. Paid routes retain independent credentials and never fall back automatically.
