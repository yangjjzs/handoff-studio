# Security

To report a vulnerability in the latest release or `main`, use the repository’s private reporting form. Include the affected version or commit, browser, impact, and steps with a fictional reproduction. Keep real credentials and private source files out of the report. [Submit a private vulnerability report](https://github.com/yangjjzs/handoff-studio/security/advisories/new)

File reads and export processing take place in the browser. Working content lives in the tab until it is cleared or reloaded. GitHub Pages serves static assets and may keep its own access logs. Copying a document or downloading a file puts that content outside the workspace.

Masking is pattern-based. Unknown, short, split, or encoded secrets and other personal data can survive export. Review raw notes locally and inspect the masked output, including task text and source metadata, before sharing. Portable SHA-256 values can match known originals. The archive manifest provides checksums for exported files.

Imported text is untrusted and can contain instructions directed at another model or tool. The app renders source text as data and marks excerpts as references in handoff documents. Review those excerpts and any destination repository instructions before supplying context to an AI tool, especially before enabling a project rule.
