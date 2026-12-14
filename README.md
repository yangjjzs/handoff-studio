# Handoff Studio

[简体中文](README.zh-CN.md) · [Open the demo](https://yangjjzs.github.io/handoff-studio/) · [Try the sample files](examples/lantern-library/README.md)

[![CI](https://github.com/yangjjzs/handoff-studio/actions/workflows/ci.yml/badge.svg)](https://github.com/yangjjzs/handoff-studio/actions/workflows/ci.yml) [![GitHub stars](https://img.shields.io/github/stars/yangjjzs/handoff-studio?style=flat)](https://github.com/yangjjzs/handoff-studio/stargazers)

Carry decisions, preferences, and next steps into a fresh AI session. Import local files, review the source-linked notes, and export the context you choose. Handoff Studio runs in your browser without an account, a model, or an API key.

![Handoff Studio showing fictional Lantern Library sources, notes, and a Codex handoff preview](docs/assets/workspace.webp)

[Watch the fictional walkthrough](docs/assets/walkthrough.gif)

## Make a handoff

1. Drop files into the workspace or paste Markdown or plain text. The demo starts with the fictional Lantern Library example. The first successful import replaces the example.
2. Describe the next task. Review or edit the notes, uncheck anything you want to leave out, and pin notes you want to keep within the limits. Each note links to its source and shows its historical message role when available.
3. Review the masked preview and the included and omitted counts. Copy or download one target document, or download the ZIP for all targets and an importable `handoff.json`.
4. Attach the exported document or paste its text in the destination AI session. Review existing project instructions before merging `AGENTS.md`, `CLAUDE.md`, `GEMINI.md`, or the Cursor rule. Internal conversation history, vendor memory, and permissions stay with their original platforms.

The ZIP contains `HANDOFF.md`, `AGENTS.md`, `CLAUDE.md`, `GEMINI.md`, `.cursor/rules/handoff.mdc`, `handoff.json`, usage instructions, and a SHA-256 manifest. To reopen the exported context, extract and import `handoff.json`.

## Supported imports

| Input | Text imported |
| --- | --- |
| UTF-8 Markdown (`.md`, `.markdown`) | Sections split at headings outside code fences, with source line ranges |
| UTF-8 text (`.txt`, `.text`) | One note per nonempty file |
| ChatGPT `.json` | Visible user and assistant text on the active branch of `mapping` conversations |
| Claude `.json` | User and assistant text from `chat_messages` |
| Codex `.jsonl`, `.ndjson` | Visible user and assistant narrative text from supported session records |
| Portable `.json` | Handoff Studio workspace export with `schemaVersion: 1` |

Extract JSON from a downloaded conversation ZIP before importing. The importers handle the shapes above. Alternate formats, attachments, embedded media, tool activity, hidden reasoning, PDF, and Office files are unsupported. [Schema details and parser behavior](docs/architecture.md#supported-import-shapes)

## Limits and privacy

- Import up to 16 MiB per file, 32 MiB and 100 eligible files per batch, and 5,000 notes per workspace. Titles allow 240 characters and note bodies and tasks allow 200,000. Portable JSON exports also fit within 16 MiB.
- The token estimate is `ceil(ASCII code points / 4 + non-ASCII code points)`. All targets share one set of notes chosen using the largest complete target estimate. Actual token counts vary by model and can exceed the estimate. Notes stay whole and oversized pins block export.
- Reviewable text is held in the current tab. Clear the workspace or reload to discard it. GitHub Pages serves static assets and may log visits. Imports are processed locally, with no content upload, automatic saving, or model calls.
- The app masks known credential and private-key patterns, with switches for email addresses and home folder paths. Unknown, short, split, or encoded secrets and other personal information can remain. The note editor shows source text for review. Inspect the exported preview, filenames, and metadata before sharing.
- Historical messages may contain prompt injection. Treat them as untrusted excerpts and review instructions before passing them to another tool. Portable source hashes can identify matching originals. [Security and reporting](SECURITY.md)

## Run locally

Use Node.js 24 LTS (24.15.0 or newer within 24.x) and npm.

```sh
git clone https://github.com/yangjjzs/handoff-studio.git
cd handoff-studio
npm ci
npm run dev
```

Open the localhost URL printed by Vite. Run `npm run check` for type checking, linting, tests and a production build. Use `npm run build` to produce `dist/`, then `npm run preview` to serve it locally. Serve `dist/` over HTTPS or localhost so the browser can use Web Crypto and module workers.

[Architecture](docs/architecture.md) · [Contributing](CONTRIBUTING.md) · [Changelog](CHANGELOG.md) · [MIT license](LICENSE) · [Third-party notices](public/THIRD_PARTY_NOTICES.txt)
