# ADR-0004: Bundle the extension with esbuild

**Status:** Accepted
**Date:** 2026-12-09

Supersedes [ADR-0001](0001-plain-tsc-over-bundler.md). Issue: [#134](https://github.com/opsmill/infrahub-vscode/issues/134). Change: [#139](https://github.com/opsmill/infrahub-vscode/pull/139).

## Context

With plain `tsc`, the packaged `.vsix` contained the whole `node_modules` folder: 4162 files, 6.87 MB. VS Code loaded many separate files when the extension started.

## Decision

`esbuild.js` bundles `src/extension.ts` and its runtime dependencies into `dist/extension.js`, with `vscode` kept external, as the [VS Code bundling guide](https://code.visualstudio.com/api/working-with-extensions/bundling-extension) describes. It also copies the schema visualizer page files into `dist/webview`. The package leaves out `node_modules/` and `out/`.

## Consequences

### Positive

- The package has 14 files and is 404 KB.

### Negative

- Two build outputs: `tsc` still compiles to `out/` for the tests, and the extension runs from `dist/`. A test in `src/test/packaging.test.ts` loads the bundle so that a module missing from it fails the tests.

### Neutral

- `npm run watch` rebuilds the bundle only. `npm run compile` also type-checks.
