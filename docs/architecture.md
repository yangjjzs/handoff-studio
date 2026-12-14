# Architecture

Handoff Studio is a static React and TypeScript app. Vite builds the page and its module worker into `dist/`. Hosting serves these static assets. File reads, parsing, masking, selection, and export all run in the browser.

1. The import client reads only files the user explicitly selects or drops. Pasted text is wrapped in a local `File`. A module worker decodes strict UTF-8 and hashes the input bytes with Web Crypto before dispatching to the parsers. [Worker and import code](../src/import/)
2. The workspace reducer holds the review state for the current tab. It tracks sources, notes, edits, task text, and selection. Byte-identical reimports deduplicate existing notes and preserve their review state. Clearing the workspace discards the current sources, notes, and task. Reloading starts a new workspace with the fictional example. [App state](../src/app/state.ts)
3. The compiler masks content and supported metadata, ranks selected notes against the next task, and builds a common selection for all five targets. The app uses that result for the preview, clipboard, target download, and ZIP. [Compilation and export code](../src/core/)

## Supported import shapes

| Format | Accepted shape and scope |
| --- | --- |
| Markdown | ATX and Setext headings outside fenced code blocks establish section boundaries. Notes preserve line ranges. |
| Plain text | One note for a nonempty UTF-8 file, with a line-range locator. |
| ChatGPT JSON | One conversation object with `mapping`, or an array of them. The parser follows parent links from `current_node`. If the ID is missing or absent from the mapping, it warns and selects the lexically first leaf with a valid parent chain. A cycle or dangling parent on the requested branch skips that conversation. Visible `user` and `assistant` string content parts become notes with message locators. |
| Claude JSON | One object with `chat_messages`, or an array of them. The parser accepts `human` or `user` and `assistant` senders. It takes `type: text` content blocks when the content array is populated, or the message’s `text` string otherwise. Locators use message IDs or positions. |
| Codex JSONL | Records have a `type` and `payload`. If the file contains `response_item` records, the parser uses visible user and assistant `message` payloads and their `input_text`, `output_text`, or `text` blocks. Otherwise it uses `event_msg` records with `user_message` or `agent_message` string text. Malformed records can produce line-specific warnings. |
| Portable Workspace JSON | A `schemaVersion: 1` object with `id`, `title`, `task`, `updatedAt`, `sources`, and `notes`. Source and note IDs are unique in their arrays, notes refer to existing sources, and source hashes use 64 hexadecimal characters. Time fields use ISO timestamps. The parser remaps IDs and preserves source links, roles, categories, selection, pins, and edited markers. |

Conversation import accepts user-facing narrative text from these schemas. Alternate branches, non-string attachments, hidden messages, reasoning, and tool activity are skipped. Open any supported conversation JSON or JSONL from a vendor archive separately. ZIP, PDF, and Office files are outside the import scope. [Normalized types](../src/core/types.ts)

A portable import into an empty workspace or over the default example can set the workspace title and task. Importing it into an existing workspace merges notes while preserving the current title and task. The portable file includes only the reviewed subset from its previous export.

The import limit is 16 MiB per file and 32 MiB or 100 eligible files per batch, whichever is reached first. A workspace holds up to 5,000 notes. Note bodies and tasks allow up to 200,000 UTF-16 code units and titles up to 240. Markdown and conversation import may shorten long display titles and report it. Oversized note bodies fail the file import. JSON nesting is limited to a depth of 100 and 250,000 nodes per parsed value. Codex JSONL allows up to 100,000 lines.

## Selection and export

Category suggestions use title patterns. Ranking puts pins first, then scores distinct words shared with the next task, with more weight on titles. Han bigrams support Chinese phrases. Equal scores keep workspace order. After fitting pins, the compiler includes each ranked whole note if it fits both the estimated token budget and the 16 MiB limit on the UTF-8 portable JSON. An over-limit pin set blocks all exports. The UI shows when selected notes are omitted.

Each complete target document is estimated with `ceil(ASCII code points / 4 + non-ASCII code points)`. The compiler applies the largest target estimate to the shared note set and includes the target wrapper and selection summary. This heuristic can be above or below the count from a model tokenizer.

Exported excerpts carry the source name, format, locator, role when present, and an edited marker when text or title changed. Document fences label these excerpts as reference material. Portable JSON carries only included notes and the sources they reference. Retained source hashes refer to original bytes or metadata supplied by an earlier portable export. They can fingerprint a known original and convey no third-party authenticity. The archive’s `manifest.json` lists hashes and byte counts for the actual other members. [Document templates](../src/core/documents.ts) · [ZIP writer](../src/core/bundle.ts)

## Hosting

GitHub Pages uses the GitHub Actions source and deploys `dist/` from `main`. For another static host, run `npm ci` and `npm run build`, then serve `dist/` over HTTPS or at localhost. Browser-local `file://` URLs and insecure remote origins can break Web Crypto, module workers, or clipboard access. [Pages workflow](../.github/workflows/pages.yml) · [Security and reporting](../SECURITY.md)
