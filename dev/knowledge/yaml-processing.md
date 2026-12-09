# YAML Processing

## Overview

The extension processes YAML in several contexts:
1. **Schema files** - YAML files under the `schemaDirectory` setting (default `schemas/`) of each Infrahub folder
2. **Infrahub config** - `.infrahub.yml` / `.infrahub.yaml` project config
3. **Language features** - Go-to-definition and document outline

## Libraries

### `yaml` (npm package)
Used for standard YAML parsing and stringification. Returns JavaScript objects.

### `yaml-ast-parser`
Used when line number information is needed (e.g., tree view items that link back to file positions). Returns an AST with position data.

See [ADR-0003](../adr/0003-yaml-ast-parser.md) for why both libraries are used.

## Infrahub Folders

`common/infrahub.ts:getInfrahubFolders()` returns the workspace folders the extension works on:
- In a workspace with one folder, that folder, with or without `.infrahub.yml`.
- In a workspace with several folders, every folder with `.infrahub.yml` or `.infrahub.yaml` at its root (`getInfrahubFile()`).

The Infrahub YAML and Infrahub Schema views show one top-level item per folder when there are several, and no folder level otherwise. Both views refresh on `onDidChangeWorkspaceFolders` and when an `.infrahub.yml` file is created or deleted. Commands that need a folder, such as Check All Schema Files, call `pickInfrahubFolder()`, which asks only when there are several. infrahubctl runs with the folder as its working directory.

## Schema Validation

`extension.ts:registerSchemaValidation()` registers a schema contributor with the `redhat.vscode-yaml` extension (declared as an `extensionDependency`). The contributor returns `https://schema.infrahub.app/infrahub/schema/latest.json` for a file when `isInSchemaDirectory()` is true, that is, when the file is a YAML file under the `schemaDirectory` of an Infrahub folder. The setting is read for each file, so a change applies without a reload, and no `yaml.schemas` setting is written. `package.json` has no `yamlValidation` patterns.

## Schema File Discovery

`schemaDirectory` is a resource-scoped setting, so each folder can have its own value. `getSchemaDirectoryPath(folder)` reads it with `getConfiguration('infrahub-vscode', folder.uri)` and resolves a relative path against the folder.

`common/infrahub.ts:findSchemaFiles(schemaDirPath)` finds the `*.yml` and `*.yaml` files in a schema directory with `vscode.workspace.findFiles`.

## Go-to-Definition

`YamlDefinitionProvider.ts` provides go-to-definition for schema references:
1. Extracts the word under cursor
2. Searches the schema files of the folder that contains the open file for matching node/generic definitions
3. Returns location of the definition

## Document Symbols

`YamlDocumentSymbolProvider.ts` provides document outline:
1. Parses YAML file structure
2. Creates hierarchical `DocumentSymbol` entries for nodes, generics, attributes, relationships
3. Supports the Outline panel and breadcrumb navigation

## GraphQL File Processing

`common/infrahub.ts` also handles GraphQL files referenced from `.infrahub.yml`:
- `parseGraphQLVariables()` - Extracts variable definitions from `.gql` files
- Used for prompting users for query variables before execution
