import * as vscode from 'vscode';
import * as fs from 'fs';
import { parseDocument } from 'yaml';
import { findSchemaFiles } from './common/infrahub';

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
    const files = await findSchemaFiles();

    for (const file of files) {
      try {
        if (token.isCancellationRequested) {
          return undefined;
        }
        const content = await fs.promises.readFile(file, 'utf8');
        const doc = parseDocument(content);
        // Search for both 'nodes' and 'generics' arrays
        for (const key of ['nodes', 'generics']) {
          const seq = doc.get(key);
          // Check if seq is a YAML sequence (has 'items' property as an array)
          if (seq && typeof seq === 'object' && Array.isArray((seq as any).items)) {
            for (const item of (seq as any).items) {
              // item is a YAMLMap
              const nodeName = item.get('name');
              const nodeNamespace = item.get('namespace');
              if (
                (nodeNamespace?.toLowerCase() + nodeName?.toLowerCase()) === word.toLowerCase()
              ) {
                // item.range gives [start, end, valueStart] offsets
                const startOffset = item.range ? item.range[0] : 0;
                // Convert offset to line number
                const preContent = content.slice(0, startOffset);
                const nodeLine = preContent.split(/\r?\n/).length - 1;
                const uri = vscode.Uri.file(file);
                const pos = new vscode.Position(nodeLine, 0);
                return new vscode.Location(uri, pos);
              }
            }
          }
        }
      } catch (err) {
        console.error('Infrahub: Failed to parse yaml file', file, err);
      }
    }
    return undefined;
  }
}
