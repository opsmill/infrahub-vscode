import * as vscode from 'vscode';
import * as fs from 'fs';
import { parse } from 'graphql';
import * as path from 'path';

/**
 * Returns the `.infrahub.yml` or `.infrahub.yaml` file at the root of the folder, or undefined.
 */
export function getInfrahubFile(folderPath: string): string | undefined {
    return ['.infrahub.yml', '.infrahub.yaml']
        .map(name => path.join(folderPath, name))
        .find(file => fs.existsSync(file));
}

/**
 * Returns the workspace folders the extension works on: the only folder of a single-folder
 * workspace, or else every folder that has an `.infrahub.yml` or `.infrahub.yaml` file at its root.
 */
export function getInfrahubFolders(): vscode.WorkspaceFolder[] {
    const folders = vscode.workspace.workspaceFolders ?? [];
    // ponytail: a single folder is always used, as before, so the Schema view works without .infrahub.yml
    if (folders.length === 1) {
        return [...folders];
    }
    return folders.filter(folder => getInfrahubFile(folder.uri.fsPath) !== undefined);
}

/**
 * Returns the absolute path of the folder's `schemaDirectory` setting. Without a folder, returns the
 * setting only when it is an absolute path.
 */
export function getSchemaDirectoryPath(folder?: vscode.WorkspaceFolder): string | undefined {
    const schemaDirectory = vscode.workspace.getConfiguration('infrahub-vscode', folder?.uri).get<string>('schemaDirectory', 'schemas');
    if (path.isAbsolute(schemaDirectory)) {
        return schemaDirectory;
    }
    return folder ? path.join(folder.uri.fsPath, schemaDirectory) : undefined;
}

/**
 * Returns the schema directory of every Infrahub folder, or the absolute `schemaDirectory`
 * setting when no folder is open.
 */
export function getSchemaDirectoryPaths(): string[] {
    const folders = getInfrahubFolders();
    const paths = folders.length > 0 ? folders.map(folder => getSchemaDirectoryPath(folder)) : [getSchemaDirectoryPath()];
    return paths.filter((p): p is string => p !== undefined);
}

/**
 * Returns true when the file is a YAML file under the `schemaDirectory` of an Infrahub folder.
 */
export function isInSchemaDirectory(filePath: string): boolean {
    if (!/\.ya?ml$/i.test(filePath)) {
        return false;
    }
    return getSchemaDirectoryPaths().some(schemaDirPath => {
        const relative = path.relative(schemaDirPath, filePath);
        return relative !== '' && relative.split(path.sep)[0] !== '..' && !path.isAbsolute(relative);
    });
}

/**
 * Returns the paths of all YAML files under the schema directory.
 */
export async function findSchemaFiles(schemaDirPath: string | undefined): Promise<string[]> {
    if (!schemaDirPath) {
        return [];
    }
    const uris = await vscode.workspace.findFiles(
        new vscode.RelativePattern(vscode.Uri.file(schemaDirPath), '**/*.{yml,yaml}'),
    );
    return uris.map(uri => uri.fsPath).sort();
}

/**
 * Returns the Infrahub folder a command runs on: the only one, or the one the user picks when
 * there are several. Returns undefined when there is none or the user cancels.
 */
export async function pickInfrahubFolder(): Promise<vscode.WorkspaceFolder | undefined> {
    const folders = getInfrahubFolders();
    if (folders.length <= 1) {
        return folders[0];
    }
    const picked = await vscode.window.showQuickPick(
        folders.map(folder => ({ label: folder.name, description: folder.uri.fsPath, folder })),
        { placeHolder: 'Select the workspace folder', ignoreFocusOut: true },
    );
    return picked?.folder;
}

export async function openFileAtLocation(filePath: string, lineNumber: number): Promise<void> {
    const doc = await vscode.workspace.openTextDocument(filePath);
    const editor = await vscode.window.showTextDocument(doc);

    const startLine = Math.max(0, lineNumber - 1);
    const range = doc.lineAt(startLine).range;
    editor.selection = new vscode.Selection(range.start, range.start);
    editor.revealRange(range, vscode.TextEditorRevealType.InCenter);
}

/**
 * Reads a GraphQL query file and returns its required and optional variables.
 */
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
        const value: string | undefined = await vscode.window.showInputBox({
            prompt: `Enter value for variable "${name}" (type: ${type})${required ? '' : ', or leave empty to omit it'}`,
            ignoreFocusOut: true,
            validateInput: input => validateVariableValue(type, input, required),
        });
        if (value === undefined) {
            // Escape cancels the whole prompt sequence; callers must stop.
            return undefined;
        }
        if (value === '') {
            // Only optional variables can be empty: leave them out of the query.
            continue;
        }
        result[name] = castVariableValue(type, value);
    }
    return result;
}

/**
 * Returns an error message for the input box, or undefined when the value is accepted.
 */
export function validateVariableValue(type: string, value: string, required: boolean): string | undefined {
    if (value === '') {
        return required ? 'This variable is required.' : undefined;
    }
    if (type === 'Int' && !/^[+-]?\d+$/.test(value.trim())) {
        return 'Enter a whole number.';
    }
    if (type === 'Float' && (value.trim() === '' || !Number.isFinite(Number(value)))) {
        return 'Enter a number.';
    }
    return undefined;
}

export function castVariableValue(type: string, value: string): any {
    switch (type) {
        case 'Int':
            return parseInt(value, 10);
        case 'Float':
            return Number(value);
        case 'Boolean':
            return value.toLowerCase() === 'true';
        case 'String':
            return value;
        default:
            return value; // fallback for custom scalars or enums
    }
}
