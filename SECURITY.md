# Security

Use a private GitHub vulnerability report if enabled for this repository. Avoid including private papers, notes, or active keys. If private reporting is unavailable, open a general issue without sensitive details to arrange private contact.

Marginalia is designed for a trusted, single-user machine. Keep the backend on loopback. It validates accepted hosts and browser origins, checks mutation headers, stores originals under generated hash names, and never exposes the configured credential in a settings response. Treat exported library backups as sensitive local files.

The desktop app stores official ChatGPT credentials in Keychain. Sign-in uses the system browser and a state-bound loopback callback. Plan usage has a separate authorization check. Model context is restricted to selected sources and research records. The review queue requires user action to apply generated changes. Model output is rendered as content and cannot issue shell commands, SQL or filesystem actions.

Writing Studio validates structured document types. Figure imports are restricted to local JPEG and PNG data. Citation formatting, source indexing and Word/Markdown exports run locally. Review sends the selected passage and explicitly included project context through the configured provider. The request ledger omits prompts, document bodies, credentials and raw provider responses.
