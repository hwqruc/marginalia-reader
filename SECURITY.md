# Security

Use a private GitHub vulnerability report if enabled for this repository. Avoid including private papers, notes, or active keys. If private reporting is unavailable, open a general issue without sensitive details to arrange private contact.

Marginalia is designed for a trusted, single-user machine. Keep the backend on loopback. It validates accepted hosts and browser origins, checks mutation headers, stores originals under generated hash names, and never exposes the configured credential in a settings response. Treat exported library backups as sensitive local files.
