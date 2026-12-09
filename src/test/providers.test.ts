import * as assert from 'assert';
import * as vscode from 'vscode';
import { serializeForScript } from '../webview/SchemaVisualizerPanel';
import { YamlDocumentSymbolProvider } from '../YamlDocumentSymbolProvider';
import { findNodeDefinitionOffset } from '../YamlDefinitionProvider';

suite('serializeForScript', () => {
	test('escapes < so schema text cannot end the script element', () => {
		const data = { description: 'Ends here </script><h1>injected</h1> <!--' };
		const json = serializeForScript(data);
		assert.ok(!json.includes('<'));
		assert.deepStrictEqual(JSON.parse(json), data);
	});
});

const schemaWithPlainValues = `nodes:
  - plain
  - name: Device
    namespace: Infra
    attributes:
      - just-a-string
      - name: hostname
        kind: Text
    relationships:
      - 42
      - name: site
        peer: LocationSite
generics:
  - other
`;

suite('YamlDocumentSymbolProvider', () => {
	test('skips list items that are not mappings', async () => {
		const document = { getText: () => schemaWithPlainValues } as vscode.TextDocument;
		const symbols = await new YamlDocumentSymbolProvider().provideDocumentSymbols(document, new vscode.CancellationTokenSource().token);
		assert.strictEqual(symbols.length, 1);
		const [node] = symbols[0].children;
		assert.strictEqual(node.name, 'InfraDevice');
		assert.deepStrictEqual(node.children.map(c => c.children.map(s => s.name)), [['hostname'], ['Rel: site']]);
	});
});

suite('findNodeDefinitionOffset', () => {
	test('skips list items that are not mappings and finds the node', () => {
		const offset = findNodeDefinitionOffset(schemaWithPlainValues, 'infradevice');
		assert.strictEqual(offset, schemaWithPlainValues.indexOf('name: Device'));
	});

	test('returns undefined when no node matches', () => {
		assert.strictEqual(findNodeDefinitionOffset('nodes: [a, b]', 'ab'), undefined);
	});
});
