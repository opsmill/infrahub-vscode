# Changelog

All notable changes to this project will be documented in this file.

The format is based on [Keep a Changelog](https://keepachangelog.com/en/1.1.0/), and this project adheres to [Semantic Versioning](https://semver.org/spec/v2.0.0.html).

<!-- towncrier release notes start -->

## [1.2.0](https://github.com/opsmill/infrahub-vscode/tree/v1.2.0) - 2026-12-09

### Security

- Setting `tls_insecure` on a server now turns off certificate checks only for that server, instead of for every HTTPS connection made by every extension in VS Code. ([#95](https://github.com/opsmill/infrahub-vscode/issues/95))
- Schema check, schema load and transform commands now pass file paths, branch names, transform names and variables to `infrahubctl` exactly as written, so a space, quote, `$`, `;` or backtick in them no longer breaks the command or runs as part of it. ([#96](https://github.com/opsmill/infrahub-vscode/issues/96))
- The GraphQL query result panel no longer allows scripts to run, so data returned by an Infrahub server cannot run code in that panel. ([#97](https://github.com/opsmill/infrahub-vscode/issues/97))
- `infrahubctl` commands no longer send an `INFRAHUB_API_TOKEN` from the shell environment to a server that has no `api_token` configured, so one server's token is not sent to another server. ([#119](https://github.com/opsmill/infrahub-vscode/issues/119))
- Text in a schema, such as a description that contains `</script>`, and server and branch names are now shown as text in the schema visualizer and can no longer change the page's HTML. ([#124](https://github.com/opsmill/infrahub-vscode/issues/124))

### Added

- In a workspace with several folders, every folder that has an `.infrahub.yml` or `.infrahub.yaml` file now has its queries, transforms and schema files listed in the Infrahub views, and commands run against the files of that folder. ([#128](https://github.com/opsmill/infrahub-vscode/issues/128))

### Changed

- Clicking a node in the schema visualizer no longer shows a pop-up message.

### Fixed

- Execute GraphQL Query now runs the query on the branch you select, and shows an error message when the query fails. ([#87](https://github.com/opsmill/infrahub-vscode/issues/87))
- `${env:VAR_NAME}` in a server's `address` and `api_token` settings now resolves in every command, the status bar and the `infrahubctl` terminal, not only in the Infrahub Servers tree view. ([#88](https://github.com/opsmill/infrahub-vscode/issues/88))
- Commands that run `infrahubctl`, such as **Check Schema File** and **Run Transform**, now use the executable set in `infrahub-vscode.infrahubctlPath` instead of the one in the active Python environment. ([#89](https://github.com/opsmill/infrahub-vscode/issues/89))
- The `infrahubctl missing` status and the warning before schema and transform commands no longer appear when no Python environment is active and `infrahubctl` is installed on the system `PATH`. ([#90](https://github.com/opsmill/infrahub-vscode/issues/90))
- When you change a server's token or address in settings, the next `infrahubctl` command for that server now uses the new values instead of the ones from when its terminal was first opened. ([#91](https://github.com/opsmill/infrahub-vscode/issues/91))
- The Infrahub Servers tree view and the **Delete Branch** command now identify the default branch from the server, so a default branch with a name other than `main` is marked as the default and cannot be deleted. ([#92](https://github.com/opsmill/infrahub-vscode/issues/92))
- Pressing Escape at any variable prompt of **Execute GraphQL Query** now cancels the command, so no further prompts appear and no query is sent. ([#93](https://github.com/opsmill/infrahub-vscode/issues/93))
- **Check All Schema Files** and **Load All Schema Files** now check or load every schema file in the schema directory, including files in subfolders, and show a message when the directory has no schema files. ([#94](https://github.com/opsmill/infrahub-vscode/issues/94))
- The extension stops its background checks when it is deactivated, and it no longer contacts the configured servers to refresh the Infrahub Servers view while that view is hidden. ([#98](https://github.com/opsmill/infrahub-vscode/issues/98))
- `infrahubctl` commands now turn off certificate checks for a server with `tls_insecure: true` when its address is written as `${env:VAR_NAME}`. ([#118](https://github.com/opsmill/infrahub-vscode/issues/118))
- The Infrahub YAML view lists every query in `.infrahub.yml` even when a query file is missing or has a syntax error, and shows why that query cannot run instead of hiding all queries. ([#120](https://github.com/opsmill/infrahub-vscode/issues/120))
- **Execute GraphQL Query** no longer sends an optional variable left empty, and rejects an `Int` or `Float` value that is not a number in the input box. ([#121](https://github.com/opsmill/infrahub-vscode/issues/121))
- The Infrahub YAML view now updates when `.infrahub.yml` or `.infrahub.yaml` is created, changed or deleted at any time, for example after a git branch switch, without reloading VS Code. ([#122](https://github.com/opsmill/infrahub-vscode/issues/122))
- Tooltips in the Infrahub YAML and Infrahub Schema views show the item's YAML as written in the file, in a correctly formatted code block. ([#123](https://github.com/opsmill/infrahub-vscode/issues/123))
- The status bar now shows the server version as soon as the extension starts, stops the version request after 5 seconds and shows "Server unreachable", and does not start a new request while one is still waiting. ([#125](https://github.com/opsmill/infrahub-vscode/issues/125))
- The Infrahub YAML and Infrahub Schema view registrations and the change event emitters of all three views are now disposed when the extension deactivates. ([#126](https://github.com/opsmill/infrahub-vscode/issues/126))
- Changing the `infrahub-vscode.schemaDirectory` setting now updates the Infrahub Schema view and editor validation without a reload, and the editor validates only the YAML files in that folder, no longer every file under `schemas/` and `models/`. ([#127](https://github.com/opsmill/infrahub-vscode/issues/127))
- The outline and go-to-definition for schema files now skip list entries under `nodes`, `generics`, `attributes` and `relationships` that are plain values instead of mappings, so the other entries are still listed and found. ([#130](https://github.com/opsmill/infrahub-vscode/issues/130))
- Check All Schema Files and Load All Schema Files show a message, instead of failing with an error, when no folder with an `.infrahub.yml` file is open.
- Running two GraphQL queries with the same name from different folders opens a result tab for each, instead of one replacing the other.
- The Schema view no longer shows "Please open a folder or workspace" each time it reloads in a workspace without an `.infrahub.yml` file. The view shows a short explanation instead.
- The Servers view loads when the same Infrahub server is configured twice.
- The check and load buttons in the Schema view show on schema files and folders only, not on each node and generic inside a file.

### Housekeeping

- The CI workflow now compiles, lints and tests the extension's TypeScript code on every pull request and push to `main`, so build and lint errors are found before a release. ([#99](https://github.com/opsmill/infrahub-vscode/issues/99))
- The extension now has unit tests for reading query variables, converting variable values, resolving `${env:VAR}` in server settings, escaping HTML in the query result panel and building the Run Transform command line. ([#100](https://github.com/opsmill/infrahub-vscode/issues/100))
- Debug logs no longer print the server API token, whole tree items or GraphQL query results, and an unused command and a menu entry that never appeared were removed. ([#101](https://github.com/opsmill/infrahub-vscode/issues/101))
- The Infrahub Servers view now creates its server clients only at startup and when the `infrahub-vscode.servers` setting changes, and clears each request's timeout timer when the request finishes. ([#129](https://github.com/opsmill/infrahub-vscode/issues/129))
- Unused imports, functions and outdated comments were removed from the extension code. ([#131](https://github.com/opsmill/infrahub-vscode/issues/131))
- The extension no longer imports types from internal `infrahub-sdk` paths or reads the private `baseUrl` property of the SDK client. ([#132](https://github.com/opsmill/infrahub-vscode/issues/132))
- **Delete Branch** now uses the same server and branch prompts as the other branch commands. ([#133](https://github.com/opsmill/infrahub-vscode/issues/133))
- The extension is now bundled into one file with esbuild, and the published package no longer contains the `node_modules` folder. ([#134](https://github.com/opsmill/infrahub-vscode/issues/134))
- Release preparation works out the version from the `changes/*` labels again, the release bump label check runs on pull requests, and the `ci/skip-changelog` label is defined in `.github/labels.yml` so the label sync keeps it.
- Repository and development files, such as `.claude/`, `dev/` and `docs/`, are left out of the published extension package. The `.claude/commands` directory symlink made the v1.1.0 publish fail.
- The development build: `npm run watch` rebuilds the `dist/` bundle that the extension runs from, and the tests load the bundle. `@vscode/test-electron` is updated to 3.1, so the tests run on macOS with VS Code 1.150.

## [1.1.0](https://github.com/opsmill/infrahub-vscode/tree/v1.1.0) - 2026-12-09

### Added

- The status bar shows a warning when `infrahubctl` is not found in the active Python environment, and schema check, schema load and transform commands ask for confirmation before they run without it. You can set the executable with `infrahub-vscode.infrahubctlPath` and hide the warning with `infrahub-vscode.showInfrahubctlWarnings`. ([#71](https://github.com/opsmill/infrahub-vscode/issues/71))

### Changed

- The schema visualizer uses the VS Code colour theme, including dark themes, and changes colours when you switch themes. This comes from `infrahub-schema-visualizer` 0.0.3.

### Housekeeping

- Extension releases are prepared as reviewable pull requests before a merge tags and publishes the extension.
- Pin towncrier in the `dev` dependency group so changelog builds resolve the same version as the lockfile and CI.
- Pull requests that change behaviour now fail unless they carry a news fragment, so the changelog is written while the author still has the context instead of being reconstructed when the release is cut.
- The changelog gate now requires a newly added news fragment; editing an existing fragment no longer satisfies it.

## [1.0.9](https://github.com/opsmill/infrahub-vscode/tree/v1.0.9) - 2026-01-28

### Added

- Added transform execution support for Infrahub YAML configuration files. The extension now detects and displays transform types (Jinja2 or Python) in the YAML tree view, automatically determines the appropriate `infrahubctl` command (`render` for Jinja2 transforms, `transform` for Python transforms), and provides context-sensitive run commands for artifact definitions. Enhanced tree view provider with improved code structure and better type detection logic. ([#30](https://github.com/opsmill/infrahub-vscode/issues/30))

## [1.0.8](https://github.com/opsmill/infrahub-vscode/tree/v1.0.8) - 2025-12-22

### Added

- Added Schema Visualizer feature to view and explore Infrahub schema as an interactive graph with filtering, node details, and export capabilities. ([#55](https://github.com/opsmill/infrahub-vscode/issues/55))

## [1.0.7](https://github.com/opsmill/infrahub-vscode/tree/v1.0.7) - 2025-12-10

### Fixed

- Fix infrahubctl terminal commands not receiving server address and API token environment variables. ([#53](https://github.com/opsmill/infrahub-vscode/issues/53))

## [1.0.6](https://github.com/opsmill/infrahub-vscode/tree/v1.0.6) - 2025-11-07

### Changed

- Use NODE_TLS_REJECT_UNAUTHORIZED environment variable instead of passing TLS options to SDK when <!-- vale off -->tls_insecure<!-- vale on --> is enabled. ([#46](https://github.com/opsmill/infrahub-vscode/issues/46))

## [1.0.5](https://github.com/opsmill/infrahub-vscode/tree/v1.0.5) - 2025-11-07

### Added

- Update SDK from 0.0.6 to 0.0.7 and Added the ability to ignore certificate errors when making requests. ([#43](https://github.com/opsmill/infrahub-vscode/issues/43))

## [1.0.4](https://github.com/opsmill/infrahub-vscode/tree/v1.0.4) - 2025-10-31

### Housekeeping

- Update opsmill icon to new version. ([#40](https://github.com/opsmill/infrahub-vscode/issues/40))

## [1.0.3](https://github.com/opsmill/infrahub-vscode/tree/v1.0.3) - 2025-10-31

### Housekeeping

- Update opsmill icon to new version. ([#40](https://github.com/opsmill/infrahub-vscode/issues/40))

## [1.0.2](https://github.com/opsmill/infrahub-vscode/tree/v1.0.2) - 2025-09-05

### Added

- Added a section for contributing guidelines to the project documentation. ([#contributing](https://github.com/opsmill/infrahub-vscode/issues/contributing))

### Fixed

- - Fixed filewatchers for the `.infrahub.yml|yaml` file to refresh tree view on change/update/delete.
  - Fixed filewatchers for the configured `schemaDirectory` folder to refresh tree view on change/update/delete to any YAML schema files.

  ([#filewatchers](https://github.com/opsmill/infrahub-vscode/issues/filewatchers))
- Fix linting issues. ([#lint](https://github.com/opsmill/infrahub-vscode/issues/lint))
- Allow wider ranges of VSCode versions to accommodate users with different setups. ([#vscode-version](https://github.com/opsmill/infrahub-vscode/issues/vscode-version))

## [1.0.1](https://github.com/opsmill/infrahub-vscode/tree/v1.0.1) - 2025-09-04

### Fixed

- Fixed an issue where the branch management icons (such as new branch and delete branch) were not showing up in the Infrahub server view.


## [1.0.0](https://github.com/opsmill/infrahub-vscode/tree/v1.0.0) - 2025-09-04

Initial release

### Added

- Enhance GraphQL query execution by prompting user for server ([#7](https://github.com/opsmill/infrahub-vscode/issues/7))
- Added banner colours and logo. ([#9](https://github.com/opsmill/infrahub-vscode/issues/9))
- Add Python snippets for Infrahub automation scripts ([#14](https://github.com/opsmill/infrahub-vscode/issues/14))
- Added Docs
- Add the ability to check and load schema files.

### Fixed

- Do not store query on TreeItem, but read GraphQL file each execution.
- Fix display to not keep opening new GraphQL result windows if targeting same query, server, and branch.

## [0.0.2](https://github.com/opsmill/infrahub-vscode/tree/v0.0.2) - 2025-08-22

### Added

- Initial Version containing the following ([#7](https://github.com/opsmill/infrahub-vscode/issues/7)):
  - Infrahub Server tree view (shows servers, status, branches)
  - Infrahub YAML tree view (visualizes .infrahub.yml/.yaml structure)
  - Go to Definition for YAML schema references
  - Document symbols for YAML files (outline support)
  - Edit YAML file from tree view
  - Status bar server info
  - YAML schema validation
  - Workspace configuration for servers and schemas
