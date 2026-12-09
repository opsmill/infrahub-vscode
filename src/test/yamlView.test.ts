import * as assert from 'assert';
import * as fs from 'fs';
import * as os from 'os';
import * as path from 'path';
import * as vscode from 'vscode';
import { load } from 'yaml-ast-parser';
import { InfrahubYamlTreeItem, infrahubTreeViewProvider, yamlTooltip } from '../treeview/infrahubYamlTreeViewProvider';

const INFRAHUB_YML = `---
queries:
  - name: good_query
    file_path: good.gql
  - name: missing_query
    file_path: missing.gql
  - name: broken_query
    file_path: broken.gql
`;

suite('Infrahub YAML view queries', () => {
	let dir: string;
	let items: InfrahubYamlTreeItem[];

	suiteSetup(async () => {
		dir = fs.mkdtempSync(path.join(os.tmpdir(), 'infrahub-yaml-'));
		fs.writeFileSync(path.join(dir, '.infrahub.yml'), INFRAHUB_YML);
		fs.writeFileSync(path.join(dir, 'good.gql'), 'query Q($name: String) { x }');
		fs.writeFileSync(path.join(dir, 'broken.gql'), 'query {');
		const provider = new infrahubTreeViewProvider({ subscriptions: [] } as unknown as vscode.ExtensionContext);
		Object.assign(provider, { workspaceRoot: dir, infrahubFile: path.join(dir, '.infrahub.yml') });
		items = await provider.getChildren(new InfrahubYamlTreeItem('queries', vscode.TreeItemCollapsibleState.Collapsed));
	});
	suiteTeardown(() => fs.rmSync(dir, { recursive: true, force: true }));

	test('lists every query when some query files are missing or invalid', () => {
		assert.deepStrictEqual(items.map(i => i.label), ['good_query', 'missing_query', 'broken_query']);
	});
	test('a valid query can be executed', () => {
		assert.strictEqual(items[0].contextValue, 'queries');
		assert.deepStrictEqual(items[0].gqlInfo, { required: [], optional: [{ name: 'name', type: 'String' }] });
	});
	test('a query that cannot be read or parsed has no query buttons and says why', () => {
		const reasons = [/ENOENT/, /Syntax/];
		items.slice(1).forEach((item, i) => {
			assert.strictEqual(item.contextValue, undefined);
			assert.strictEqual(item.description, 'cannot read or parse query file');
			assert.match((item.tooltip as vscode.MarkdownString).value, reasons[i]);
		});
	});
});

suite('YAML tooltip', () => {
	test('shows the list item as written, in a closed yaml code block', () => {
		const contents = 'nodes:\n  - name: Device\n    namespace: Infra\n  - name: Other\n';
		const seq = (load(contents) as any).mappings[0].value;
		assert.strictEqual(
			yamlTooltip(contents, seq.items[0]).value,
			'\n```yaml\n  - name: Device\n    namespace: Infra\n```\n',
		);
	});
});
