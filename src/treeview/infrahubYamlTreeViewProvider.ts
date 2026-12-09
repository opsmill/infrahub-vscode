import * as vscode from 'vscode';
import * as fs from 'fs';
import * as path from 'path';
import { load, YAMLMapping, YAMLSequence, YAMLNode, YamlMap } from 'yaml-ast-parser';
import { getInfrahubFile, getInfrahubFolders, parseGraphQLQuery } from '../common/infrahub';

/**
 * Builds a tooltip that shows a YAML node as it is written in the file, from the
 * start of the line it begins on (so a list item keeps its `- `).
 */
export function yamlTooltip(contents: string, node: YAMLNode): vscode.MarkdownString {
    const lineStart = contents.lastIndexOf('\n', node.startPosition - 1) + 1;
    return new vscode.MarkdownString().appendCodeblock(
        contents.substring(lineStart, node.endPosition).trimEnd(),
        'yaml',
    );
}

export class InfrahubYamlTreeItem extends vscode.TreeItem {
    label: string;
    filePath?: string = undefined;
    lineNumber?: number = undefined;
    gqlFilePath?: string = undefined;
    gqlInfo?: { [key: string]: any } = undefined;
    transformation?: { [key: string]: any } = undefined;
    transform_type?: string = undefined;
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

export class infrahubTreeViewProvider implements vscode.TreeDataProvider<InfrahubYamlTreeItem> {
    private _onDidChangeTreeData: vscode.EventEmitter<InfrahubYamlTreeItem | undefined | void> =
        new vscode.EventEmitter<InfrahubYamlTreeItem | undefined | void>();
    readonly onDidChangeTreeData: vscode.Event<InfrahubYamlTreeItem | undefined | void> =
        this._onDidChangeTreeData.event;

    dispose(): void {
        this._onDidChangeTreeData.dispose();
    }

    constructor(context: vscode.ExtensionContext) {
        console.log('Infrahub: Initializing Infrahub YAML Tree View Provider');
        // The view reads the files on each refresh, so it follows .infrahub.yml files and
        // workspace folders that are created, changed, added or removed.
        const watcher = vscode.workspace.createFileSystemWatcher('**/{.infrahub.yml,.infrahub.yaml}');
        watcher.onDidCreate(() => this.refresh());
        watcher.onDidChange(() => this.refresh());
        watcher.onDidDelete(() => this.refresh());
        context.subscriptions.push(
            watcher,
            vscode.workspace.onDidChangeWorkspaceFolders(() => this.refresh()),
        );
    }

    refresh(): void {
        this._onDidChangeTreeData.fire();
    }

    getTreeItem(element: InfrahubYamlTreeItem): InfrahubYamlTreeItem {
        return element;
    }

    async getChildren(element?: InfrahubYamlTreeItem): Promise<InfrahubYamlTreeItem[]> {
        if (element?.folder) {
            return element.filePath ? this.getKeys(element.filePath) : [];
        }
        if (element) {
            // For each key, show its values as children
            return element.filePath ? this.getValues(element.label, element.filePath) : [];
        }
        const folders = getInfrahubFolders().flatMap(folder => {
            const infrahubFile = getInfrahubFile(folder.uri.fsPath);
            return infrahubFile ? [{ folder, infrahubFile }] : [];
        });
        if (folders.length === 1) {
            // Top-level: show keys from .infrahub.yml
            return this.getKeys(folders[0].infrahubFile);
        }
        // Several folders: one top-level item per folder, which opens its .infrahub.yml
        return folders.map(({ folder, infrahubFile }) => {
            const item = new InfrahubYamlTreeItem(folder.name, vscode.TreeItemCollapsibleState.Expanded, infrahubFile, 0);
            item.folder = folder;
            item.tooltip = folder.uri.fsPath;
            return item;
        });
    }

    private async getKeys(infrahubFile: string): Promise<InfrahubYamlTreeItem[]> {
        try {
            const fileContents = await fs.promises.readFile(infrahubFile, 'utf8');
            const ast = load(fileContents);
            if (ast && ast.kind === 2 /* MAP */) {
                const rootMap = ast as YamlMap;
                const items = rootMap.mappings.map((mapping: YAMLMapping) => {
                    const key = mapping.key.value;
                    // Calculate line number for the key
                    const line = fileContents.substring(0, mapping.key.startPosition).split('\n').length;
                    const treeItem = new InfrahubYamlTreeItem(
                        key,
                        vscode.TreeItemCollapsibleState.Collapsed,
                        infrahubFile,
                        line,
                    );
                    treeItem.command = {
                        command: 'infrahub.editInfrahubYaml',
                        title: 'Edit in .infrahub.yml',
                        arguments: [treeItem],
                    };
                    return treeItem;
                });
                return items;
            }
        } catch (e) {
            console.error('Error in getKeys with yaml-ast-parser:', e);
        }
        return [];
    }

    private async getValues(key: string, infrahubFile: string): Promise<InfrahubYamlTreeItem[]> {
        console.log(`Infrahub: Getting values for key: ${key}`);
        try {
            const fileContents = await fs.promises.readFile(infrahubFile, 'utf8');
            const ast = load(fileContents);

            if (!ast || ast.kind !== 2 /* MAP */) {
                return [];
            }

            const rootMap = ast as YamlMap;
            const mapping = rootMap.mappings.find((m: YAMLMapping) => m.key.value === key);
            
            if (!mapping?.value || mapping.value.kind !== 3 /* SEQ */) {
                return [];
            }

            const seq = mapping.value as YAMLSequence;
            const items = await Promise.all(seq.items.map(async (item: YAMLNode) => {
                return this.createTreeItemFromYamlNode(item, key, fileContents, ast, infrahubFile);
            }));
            
            return items;
        } catch (e) {
            console.error('Error in getValues:', e);
            return [];
        }
    }

    /**
     * Creates a tree item from a YAML node with appropriate context and metadata
     */
    private async createTreeItemFromYamlNode(
        item: YAMLNode, 
        key: string, 
        fileContents: string, 
        ast: any,
        infrahubFile: string
    ): Promise<InfrahubYamlTreeItem> {
        const line = fileContents.substring(0, item.startPosition).split('\n').length;
        const { label, file_path } = this.extractBasicProperties(item);
        
        const itemNode = new InfrahubYamlTreeItem(
            label,
            vscode.TreeItemCollapsibleState.None,
            infrahubFile,
            line,
        );

        // Set common properties
        itemNode.tooltip = yamlTooltip(fileContents, item);
        itemNode.command = this.createEditCommand(itemNode);

        // Apply key-specific processing
        await this.applyKeySpecificProcessing(itemNode, key, item, ast, file_path);

        return itemNode;
    }

    /**
     * Extracts basic properties (name, file_path) from a YAML map item
     */
    private extractBasicProperties(item: YAMLNode): { label: string; file_path?: string } {
        let label = 'item';
        let file_path: string | undefined;

        if (item.kind === 2 /* MAP */) {
            const mapItem = item as YamlMap;
            const nameMapping = mapItem.mappings.find((m: YAMLMapping) => m.key.value === 'name');
            const pathMapping = mapItem.mappings.find((m: YAMLMapping) => m.key.value === 'file_path');
            
            if (nameMapping?.value) {
                label = nameMapping.value.value;
            }
            if (pathMapping?.value) {
                file_path = pathMapping.value.value;
            }
        }

        return { label, file_path };
    }

    /**
     * Creates edit command for tree item
     */
    private createEditCommand(itemNode: InfrahubYamlTreeItem): vscode.Command {
        return {
            command: 'infrahub.editInfrahubYaml',
            title: 'Edit in .infrahub.yml',
            arguments: [itemNode],
        };
    }

    /**
     * Applies key-specific processing to tree items
     */
    private async applyKeySpecificProcessing(
        itemNode: InfrahubYamlTreeItem,
        key: string,
        item: YAMLNode,
        ast: any,
        file_path?: string
    ): Promise<void> {
        switch (key) {
            case 'queries':
                await this.processQueriesItem(itemNode, file_path);
                break;
            case 'jinja2_transforms':
            case 'python_transforms':
                this.processTransformItem(itemNode, key, item);
                break;
            case 'artifact_definitions':
                this.processArtifactDefinitionItem(itemNode, item, ast);
                break;
        }
    }

    /**
     * Processes query items with GraphQL parsing
     */
    private async processQueriesItem(itemNode: InfrahubYamlTreeItem, file_path?: string): Promise<void> {
        if (!file_path) {
            return;
        }

        // file_path is relative to the folder that holds .infrahub.yml
        const absolutePath = path.join(path.dirname(itemNode.filePath!), file_path);
        itemNode.gqlFilePath = absolutePath;
        try {
            itemNode.gqlInfo = await parseGraphQLQuery(absolutePath);
            itemNode.contextValue = 'queries';
        } catch (e) {
            // Keep the item, without the query buttons, and say why it cannot run.
            const reason = e instanceof Error ? e.message : String(e);
            itemNode.description = 'cannot read or parse query file';
            if (itemNode.tooltip instanceof vscode.MarkdownString) {
                itemNode.tooltip.appendMarkdown('\n\n').appendText(`Query file ${file_path}: ${reason}`);
            }
        }
    }

    /**
     * Processes transform items (jinja2_transforms and python_transforms)
     */
    private processTransformItem(itemNode: InfrahubYamlTreeItem, key: string, item: YAMLNode): void {
        if (item.kind !== 2 /* MAP */) {
            return;
        }

        const mapItem = item as YamlMap;
        const nameMapping = mapItem.mappings.find((m: YAMLMapping) => m.key.value === 'name');
        
        if (!nameMapping?.value) {
            return;
        }

        itemNode.contextValue = 'transforms';
        itemNode.transform_type = key === 'jinja2_transforms' ? 'jinja' : 'python';
        itemNode.transformation = { name: nameMapping.value.value };
    }

    /**
     * Processes artifact definition items with transform type detection
     */
    private processArtifactDefinitionItem(itemNode: InfrahubYamlTreeItem, item: YAMLNode, ast: any): void {
        if (item.kind !== 2 /* MAP */) {
            return;
        }

        const mapItem = item as YamlMap;
        const transformationMapping = mapItem.mappings.find((m: YAMLMapping) => m.key.value === 'transformation');
        
        if (!transformationMapping?.value) {
            return;
        }

        const transformationName = transformationMapping.value.value;
        itemNode.contextValue = 'transforms';
        itemNode.transformation = { name: transformationName };
        itemNode.transform_type = this.getTransformType(transformationName, ast);
        
        // Update label to show transform type
        if (itemNode.transform_type) {
            itemNode.label = `${itemNode.label} (${itemNode.transform_type})`;
        }
        
    }

    /**
     * Determines the transform type (python or jinja) by searching for the transformation name
     * in the python_transforms or jinja2_transforms sections of the YAML file
     */
    private getTransformType(transformationName: string, ast: any): string | undefined {
        if (!ast || ast.kind !== 2 /* MAP */) {
            return undefined;
        }

        const rootMap = ast as YamlMap;
        const transformSections = [
            { key: 'python_transforms', type: 'python' },
            { key: 'jinja2_transforms', type: 'jinja' }
        ];

        for (const section of transformSections) {
            const sectionMapping = rootMap.mappings.find((m: YAMLMapping) => m.key.value === section.key);
            
            if (sectionMapping?.value?.kind === 3 /* SEQ */) {
                const sequence = sectionMapping.value as YAMLSequence;
                const found = sequence.items.some((item: YAMLNode) => {
                    if (item.kind !== 2 /* MAP */) {
                        return false;
                    }
                    const mapItem = item as YamlMap;
                    const nameMapping = mapItem.mappings.find((m: YAMLMapping) => m.key.value === 'name');
                    return nameMapping?.value?.value === transformationName;
                });
                
                if (found) {
                    return section.type;
                }
            }
        }

        return undefined;
    }
}
