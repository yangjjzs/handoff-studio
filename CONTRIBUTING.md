# Contributing

Use Node.js 24 LTS (24.15.0 or newer within 24.x) and npm. From your checkout, install the locked dependencies and start Vite.

```sh
npm ci
npm run dev
```

Run `npm run check` before sending a pull request. It runs type checking, ESLint, Vitest in single-run mode, and the production build. To run only the tests, use `npm test -- --run`.

For parser changes, use a small fictional sample that exercises the changed format or edge case. For UI changes, check the browser behavior from import through preview and export. Keep the English and Simplified Chinese UI text in sync. [Architecture](docs/architecture.md)

When reporting a bug, include the browser, file format, and steps to reproduce. Use fictional or synthetic content in files, screenshots, and logs. [Open an issue](https://github.com/yangjjzs/handoff-studio/issues/new/choose) · [Report a security issue](SECURITY.md)
