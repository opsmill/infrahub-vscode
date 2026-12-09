import * as assert from 'assert';
import * as fs from 'fs';
import * as os from 'os';
import * as path from 'path';
import * as vscode from 'vscode';
import { getInfrahubFolders, isInSchemaDirectory } from '../common/infrahub';
import { InfrahubYamlTreeItem, infrahubTreeViewProvider } from '../treeview/infrahubYamlTreeViewProvider';
import { InfrahubSchemaProvider } from '../treeview/infrahubSchemaTreeViewProvider';

suite('Workspace with several folders', () => {
	let root: string;
	let folders: vscode.WorkspaceFolder[];
	let original: PropertyDescriptor | undefined;

	const setFolders = (value: vscode.WorkspaceFolder[]) =>
		Object.defineProperty(vscode.workspace, 'workspaceFolders', { get: () => value, configurable: true });

	suiteSetup(() => {
		root = fs.mkdtempSync(path.join(os.tmpdir(), 'infrahub-multi-'));
		folders = ['alpha', 'beta', 'plain'].map((name, index) => {
			const dir = path.join(root, name);
			fs.mkdirSync(path.join(dir, 'schemas'), { recursive: true });
			fs.writeFileSync(path.join(dir, 'schemas', `${name}.yml`), 'nodes: []\n');
			return { uri: vscode.Uri.file(dir), name, index };
		});
		fs.writeFileSync(path.join(root, 'alpha', '.infrahub.yml'), 'queries:\n  - name: q_alpha\n    file_path: q.gql\n');
		fs.writeFileSync(path.join(root, 'beta', '.infrahub.yaml'), 'queries:\n  - name: q_beta\n    file_path: q.gql\n');
		fs.writeFileSync(path.join(root, 'alpha', 'q.gql'), 'query A { x }');
		fs.writeFileSync(path.join(root, 'beta', 'q.gql'), 'query B($id: ID!) { x }');
		original = Object.getOwnPropertyDescriptor(vscode.workspace, 'workspaceFolders');
		setFolders(folders);
	});
	suiteTeardown(() => {
		if (original) {
			Object.defineProperty(vscode.workspace, 'workspaceFolders', original);
		}
		fs.rmSync(root, { recursive: true, force: true });
	});

	test('uses only the folders that have .infrahub.yml or .infrahub.yaml', () => {
		assert.deepStrictEqual(getInfrahubFolders().map(f => f.name), ['alpha', 'beta']);
	});

	test('validates the schema files of every Infrahub folder', () => {
		assert.ok(isInSchemaDirectory(path.join(root, 'alpha', 'schemas', 'alpha.yml')));
		assert.ok(isInSchemaDirectory(path.join(root, 'beta', 'schemas', 'beta.yml')));
		assert.ok(!isInSchemaDirectory(path.join(root, 'plain', 'schemas', 'plain.yml')));
	});

	test('the YAML view lists each folder and its queries, read from that folder', async () => {
		const provider = new infrahubTreeViewProvider({ subscriptions: [] } as unknown as vscode.ExtensionContext);
		const top = await provider.getChildren();
		assert.deepStrictEqual(top.map(i => i.label), ['alpha', 'beta']);
		const keys = await provider.getChildren(top[1]);
		assert.deepStrictEqual(keys.map(i => i.label), ['queries']);
		const [query] = await provider.getChildren(keys[0]);
		assert.strictEqual(query.label, 'q_beta');
		assert.strictEqual(query.gqlFilePath, path.join(root, 'beta', 'q.gql'));
		assert.deepStrictEqual(query.gqlInfo?.required, [{ name: 'id', type: 'ID' }]);
	});

	test('the Schema view lists each folder and its schema files', async () => {
		const provider = new InfrahubSchemaProvider();
		try {
			const top = await provider.getChildren();
			assert.deepStrictEqual(top.map(i => i.label), ['alpha', 'beta']);
			assert.strictEqual(top[0].filePath, path.join(root, 'alpha', 'schemas'));
			const files = await provider.getChildren(top[0]);
			assert.deepStrictEqual(files.map(i => i.label), [path.join('schemas', 'alpha.yml')]);
		} finally {
			provider.dispose();
		}
	});

	test('with one Infrahub folder, the views show no folder level', async () => {
		setFolders([folders[0], folders[2]]);
		const yaml = new infrahubTreeViewProvider({ subscriptions: [] } as unknown as vscode.ExtensionContext);
		const schema = new InfrahubSchemaProvider();
		try {
			assert.deepStrictEqual((await yaml.getChildren()).map((i: InfrahubYamlTreeItem) => i.label), ['queries']);
			assert.deepStrictEqual((await schema.getChildren()).map(i => i.label), [path.join('schemas', 'alpha.yml')]);
		} finally {
			schema.dispose();
			setFolders(folders);
		}
	});
});
