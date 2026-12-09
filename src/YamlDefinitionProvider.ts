import * as vscode from 'vscode';
import * as fs from 'fs';
import { isMap, isSeq, parseDocument } from 'yaml';
import { findSchemaFiles, getSchemaDirectoryPath } from './common/infrahub';

export class YamlDefinitionProvider implements vscode.DefinitionProvider {
  async provideDefinition(
    document: vscode.TextDocument,
    position: vscode.Position,
    token: vscode.CancellationToken
  ): Promise<vscode.Definition | undefined> {
    const wordRange = document.getWordRangeAtPosition(position);
    if (!wordRange) {
      return undefined;
    }
    const word = document.getText(wordRange);
    const files = await findSchemaFiles(getSchemaDirectoryPath(vscode.workspace.getWorkspaceFolder(document.uri)));

    for (const file of files) {
      try {
        if (token.isCancellationRequested) {
          return undefined;
        }
        const content = await fs.promises.readFile(file, 'utf8');
        const startOffset = findNodeDefinitionOffset(content, word);
        if (startOffset !== undefined) {
          // Convert offset to line number
          const nodeLine = content.slice(0, startOffset).split(/\r?\n/).length - 1;
          return new vscode.Location(vscode.Uri.file(file), new vscode.Position(nodeLine, 0));
        }
      } catch (err) {
        console.error('Infrahub: Failed to parse yaml file', file, err);
      }
    }
    return undefined;
  }
}

/**
 * Returns the offset of the node or generic in `content` whose namespace and name
 * match `word` (case-insensitive), or undefined. Items that are not mappings are skipped.
 */
export function findNodeDefinitionOffset(content: string, word: string): number | undefined {
  const doc = parseDocument(content);
  for (const key of ['nodes', 'generics']) {
    const seq = doc.get(key);
    if (!isSeq(seq)) {
      continue;
    }
    for (const item of seq.items) {
      if (!isMap(item)) {
        continue;
      }
      const nodeName = item.get('name');
      const nodeNamespace = item.get('namespace');
      if (`${nodeNamespace}${nodeName}`.toLowerCase() === word.toLowerCase()) {
        return item.range ? item.range[0] : 0;
      }
    }
  }
  return undefined;
}
