# Changelog

All notable changes to this project will be documented in this file.

The format is based on [Keep a Changelog](https://keepachangelog.com/en/1.1.0/), and this project adheres to [Semantic Versioning](https://semver.org/spec/v2.0.0.html).

<!-- towncrier release notes start -->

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
