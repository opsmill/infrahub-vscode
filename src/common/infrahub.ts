import * as vscode from 'vscode';
import * as fs from 'fs';
import { parse } from 'graphql';
import * as path from 'path';

export function searchForConfigSchemaFiles(): { [filePath: string]: any } {
    const config = vscode.workspace.getConfiguration('infrahub-vscode');
    const schemaDirectory = config.get<string>('schemaDirectory', 'schemas');
    const workspaceRoot = vscode.workspace.workspaceFolders?.[0]?.uri.fsPath;
    if (!workspaceRoot) {
        return {};
    }
    const schemaDirPath = path.isAbsolute(schemaDirectory)
        ? schemaDirectory
        : path.join(workspaceRoot, schemaDirectory);
    const results: { [filePath: string]: any } = {};
    function findYamlFiles(dir: string): string[] {
        let files: string[] = [];
        try {
            const list = fs.readdirSync(dir);
            for (const file of list) {
                const fullPath = path.join(dir, file);
                const stat = fs.statSync(fullPath);
                if (stat.isDirectory()) {
                    files = files.concat(findYamlFiles(fullPath));
                } else if (file.endsWith('.yaml') || file.endsWith('.yml')) {
                    files.push(fullPath);
                }
            }
        } catch (err) {
            // Ignore errors for missing directories
        }
        return files;
    }
    const yamlFiles = findYamlFiles(schemaDirPath);
    for (const filePath of yamlFiles) {
        try {
            const fileContents = fs.readFileSync(filePath, 'utf8');
            // Use yaml-ast-parser for AST parsing
            const { load } = require('yaml-ast-parser');
            const ast = load(fileContents);
            results[filePath] = ast;
        } catch (err) {
            // Ignore parse errors
        }
    }
    return results;
}

export async function openFileAtLocation(filePath: string, lineNumber: number): Promise<void> {
    const doc = await vscode.workspace.openTextDocument(filePath);
    const editor = await vscode.window.showTextDocument(doc);

    const startLine = Math.max(0, lineNumber - 1);
    const range = doc.lineAt(startLine).range;
    editor.selection = new vscode.Selection(range.start, range.start);
    editor.revealRange(range, vscode.TextEditorRevealType.InCenter);
}

// Keeping this for now as we'll use it when adding the execute graphql query button in the InfrahubYamlTree view
export async function parseGraphQLQuery(path: string): Promise<{ [key: string]: any }> {
    const content = fs.readFileSync(path, 'utf8');
    const ast = parse(content);
    const foundVars: { [key: string]: any } = { required: [], optional: [] };

    function getTypeName(typeNode: any): string {
        if (typeNode.kind === 'NonNullType' || typeNode.kind === 'ListType') {
            return getTypeName(typeNode.type);
        }
        // NamedType
        return typeNode.name.value;
    }

    for (const def of ast.definitions) {
        if ('variableDefinitions' in def && def.variableDefinitions) {
            for (const v of def.variableDefinitions) {
                const varName = v.variable.name.value;
                const varType = getTypeName(v.type);
                if (v.type.kind === 'NonNullType') {
                    foundVars['required'].push({ name: varName, type: varType });
                } else {
                    foundVars['optional'].push({ name: varName, type: varType });
                }
            }
        }
    }
    console.log(JSON.stringify(foundVars, null, 2));
    return foundVars;
}

export async function promptForVariables(
    variableTypes: { [key: string]: any }[],
    required: boolean = false,
): Promise<Record<string, any> | undefined> {
    const result: Record<string, any> = {};
    for (const varDef of variableTypes) {
        const name = varDef['name'];
        const type = varDef['type'];
        let value: string | undefined = await vscode.window.showInputBox({
            prompt: `Enter value for variable "${name}" (type: ${type})`,
            ignoreFocusOut: true,
        });
        while (required && value === '') {
            vscode.window.showErrorMessage(`Variable "${name}" is required.`);
            value = await vscode.window.showInputBox({
                prompt: `${name} is required. Enter value for variable "${name}" (type: ${type})`,
                ignoreFocusOut: true,
            });
        }
        if (value === undefined) {
            // Escape cancels the whole prompt sequence; callers must stop.
            return undefined;
        }
        result[name] = castVariableValue(type, value);
    }
    return result;
}

export function castVariableValue(type: string, value: string): any {
    switch (type) {
        case 'Int':
            return parseInt(value, 10);
        case 'Float':
            return parseFloat(value);
        case 'Boolean':
            return value.toLowerCase() === 'true';
        case 'String':
            return value;
        default:
            return value; // fallback for custom scalars or enums
    }
}