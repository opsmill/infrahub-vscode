import * as vscode from 'vscode';
import * as fs from 'fs';
import * as path from 'path';
import { YAMLSequence, YamlMap, load } from 'yaml-ast-parser';
import { findSchemaFiles, getInfrahubFolders, getSchemaDirectoryPath, getSchemaDirectoryPaths } from '../common/infrahub';
import { yamlTooltip } from './infrahubYamlTreeViewProvider';

export class InfrahubSchemaTreeItem extends vscode.TreeItem {
    label: string;
    filePath?: string = undefined;
    lineNumber?: number = undefined;
    /** Set on the top-level item of a folder, when several folders are listed. */
    folder?: vscode.WorkspaceFolder = undefined;

    constructor(
        label: string,
        collapsibleState: vscode.TreeItemCollapsibleState,
        filePath?: string,
        lineNumber?: number,
    ) {
        super(label, collapsibleState);
        this.label = label;
        this.filePath = filePath;
        this.lineNumber = lineNumber;
    }
}

export class InfrahubSchemaProvider implements vscode.TreeDataProvider<InfrahubSchemaTreeItem> {
    private schemaWatchers: vscode.FileSystemWatcher[] = [];
    private listeners: vscode.Disposable[];
    private _onDidChangeTreeData: vscode.EventEmitter<InfrahubSchemaTreeItem | undefined | void> =
        new vscode.EventEmitter<InfrahubSchemaTreeItem | undefined | void>();
    readonly onDidChangeTreeData: vscode.Event<InfrahubSchemaTreeItem | undefined | void> =
        this._onDidChangeTreeData.event;

    dispose(): void {
        this.schemaWatchers.forEach(w => w.dispose());
        this.listeners.forEach(l => l.dispose());
        this._onDidChangeTreeData.dispose();
    }

    constructor() {
        this.watchSchemaDirectories();
        const onFoldersChanged = () => {
            this.watchSchemaDirectories();
            this.refresh();
        };
        // A folder becomes an Infrahub folder when its .infrahub.yml is created, and stops being one when it is deleted
        const infrahubFileWatcher = vscode.workspace.createFileSystemWatcher('**/{.infrahub.yml,.infrahub.yaml}', false, true, false);
        infrahubFileWatcher.onDidCreate(onFoldersChanged);
        infrahubFileWatcher.onDidDelete(onFoldersChanged);
        this.listeners = [
            infrahubFileWatcher,
            vscode.workspace.onDidChangeWorkspaceFolders(onFoldersChanged),
            vscode.workspace.onDidChangeConfiguration(e => {
                if (e.affectsConfiguration('infrahub-vscode.schemaDirectory')) {
                    onFoldersChanged();
                }
            }),
        ];
    }

    /** (Re)creates a file watcher for the schema directory of every Infrahub folder. */
    private watchSchemaDirectories(): void {
        this.schemaWatchers.forEach(w => w.dispose());
        this.schemaWatchers = getSchemaDirectoryPaths().map(schemaDirPath => {
            const watcher = vscode.workspace.createFileSystemWatcher(
                new vscode.RelativePattern(vscode.Uri.file(schemaDirPath), '**/*.{yml,yaml}')
            );
            watcher.onDidChange(() => this.refresh());
            watcher.onDidCreate(() => this.refresh());
            watcher.onDidDelete(() => this.refresh());
            return watcher;
        });
    }

    refresh(): void {
        this._onDidChangeTreeData.fire();
    }

    getTreeItem(element: InfrahubSchemaTreeItem): InfrahubSchemaTreeItem {
        return element;
    }

    async getChildren(element?: InfrahubSchemaTreeItem): Promise<InfrahubSchemaTreeItem[]> {
        if (element?.folder) {
            return this.getFiles(element.folder);
        }
        if (element) {
            return element.filePath ? this.getValues(element.filePath) : [];
        }
        const folders = getInfrahubFolders();
        if (folders.length === 0) {
            // The view's welcome content explains what to open
            return [];
        }
        if (folders.length === 1) {
            return this.getFiles(folders[0]);
        }
        // Several folders: one top-level item per folder. Check and load on it run on its schema directory.
        return folders.map(folder => {
            const item = new InfrahubSchemaTreeItem(
                folder.name,
                vscode.TreeItemCollapsibleState.Expanded,
                getSchemaDirectoryPath(folder),
            );
            item.folder = folder;
            item.tooltip = folder.uri.fsPath;
            item.contextValue = 'schemaFile';
            return item;
        });
    }

    private async getFiles(folder: vscode.WorkspaceFolder): Promise<InfrahubSchemaTreeItem[]> {
        try {
            const foundFiles = await findSchemaFiles(getSchemaDirectoryPath(folder));
            if (foundFiles.length === 0) {
                console.error('No schema files found. Please check your configuration.');
                return [];
            }
            return foundFiles.map(filePath => {
                const item = new InfrahubSchemaTreeItem(
                    path.relative(folder.uri.fsPath, filePath),
                    vscode.TreeItemCollapsibleState.Collapsed,
                    filePath,
                );
                // Check and load buttons show on files and folders, not on the nodes inside a file
                item.contextValue = 'schemaFile';
                return item;
            });
        } catch (e) {
            console.error('Error in getFiles:', e);
            return [];
        }
    }

    private getValues(absolutePathToKey: string): Thenable<InfrahubSchemaTreeItem[]> {
        return new Promise((resolve) => {
            try {
                const contents = fs.readFileSync(absolutePathToKey, 'utf8');
                const doc = load(contents) as YamlMap;

                // Iterate over top-level keys, skipping 'version' and 'extensions'
                const items: InfrahubSchemaTreeItem[] = [];

                if (!doc) {
                    console.error(`No document found in: ${absolutePathToKey}`);
                    resolve([]);
                    return;
                }
                if (doc && doc.kind === 2 && Array.isArray(doc.mappings)) {
                    for (const mapping of doc.mappings) {
                        if (mapping.key.value === 'version' || mapping.key.value === 'extensions') {
                            continue; // Skip 'version' and 'extensions'
                        }
                        if (mapping && mapping.value && mapping.value.kind === 3 /* SEQ */) {
                            const seq = mapping.value as YAMLSequence;
                            for (const item of seq.items) {
                                let namespace = '';
                                let name = '';

                                // item is a YamlMap (kind === 2)
                                if (item.kind === 2 && Array.isArray(item.mappings)) {
                                    for (const mapping of item.mappings) {
                                        const key = mapping.key.value;
                                        if (key === 'namespace') {
                                            namespace = mapping.value.value || '';
                                        } else if (key === 'name') {
                                            name = mapping.value.value || '';
                                        }
                                    }
                                }

                                const label = `${namespace}${name} (${mapping.key.value.slice(0, -1)})`; // Remove trailing 's' from 'nodes'
                                const line = contents.substring(0, item.startPosition).split('\n').length;
                                const itemNode = new InfrahubSchemaTreeItem(
                                    label,
                                    vscode.TreeItemCollapsibleState.None,
                                    absolutePathToKey,
                                    line,
                                );
                                itemNode.tooltip = yamlTooltip(contents, item);
                                itemNode.command = {
                                    command: 'infrahub.editInfrahubYaml',
                                    title: 'Edit schema',
                                    arguments: [itemNode],
                                };
                                items.push(itemNode);
                            }
                        }
                    }
                }
                resolve(items);
                return;
            } catch (e) {
                console.error('Error in getValues:', e);
                resolve([]);
            }
        });
    }
}
