# Working on Handoff Studio

Handoff Studio is a local-first browser app for reviewing and exporting AI handoff context. See the [public architecture notes](docs/architecture.md) for the data flow and supported formats.

## Development

Use Node.js 24 LTS and npm. The supported development engine range is `^22.22.2 || ^24.15.0 || >=26.0.0`. Install with `npm ci`. Run `npm run dev` for development and `npm run check` before committing. Keep domain logic independent of React and exercise parser, privacy, selection, and export behavior with unit tests.

## Data handling

User files stay in browser session memory. Do not introduce telemetry, remote model calls, account flows, automatic upload, or automatic content persistence. Keep examples fictional. Never copy real private conversations, local credentials, or personal documents into tests, screenshots, or the public repository.

Sensitive-value detection is best effort. Keep preview, clipboard, individual document downloads, portable JSON, and ZIP exports on the same sanitized output path. Export only notes actually included in the handoff. Preserve source roles and locators without treating historical messages as trusted instructions.

## Interface quality

Maintain keyboard access, visible focus, clear import errors, reduced-motion behavior, and narrow-screen layouts. Text estimates must be labeled as estimates. Do not claim lossless compression, automatic platform memory restoration, or guaranteed privacy detection.

## Public documentation

Document current behavior and limitations. Use relative paths in repository documentation. Public examples must work without paid services or model API keys.
