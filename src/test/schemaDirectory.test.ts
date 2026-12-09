import * as assert from 'assert';
import * as os from 'os';
import * as path from 'path';
import * as vscode from 'vscode';
import { getSchemaDirectoryPath, isInSchemaDirectory } from '../common/infrahub';
import { InfrahubSchemaProvider } from '../treeview/infrahubSchemaTreeViewProvider';

suite('schemaDirectory setting', () => {
	const config = () => vscode.workspace.getConfiguration('infrahub-vscode');
	const dirA = path.join(os.tmpdir(), 'infrahub-schemas-a');
	const dirB = path.join(os.tmpdir(), 'infrahub-schemas-b');

	setup(async () => {
		await config().update('schemaDirectory', dirA, vscode.ConfigurationTarget.Global);
	});

	teardown(async () => {
		await config().update('schemaDirectory', undefined, vscode.ConfigurationTarget.Global);
	});

	test('isInSchemaDirectory matches only YAML files under the setting', async () => {
		assert.strictEqual(getSchemaDirectoryPath(), dirA);
		assert.ok(isInSchemaDirectory(path.join(dirA, 'base.yml')));
		assert.ok(isInSchemaDirectory(path.join(dirA, 'nested', 'dcim.yaml')));
		assert.ok(!isInSchemaDirectory(path.join(dirA, 'notes.txt')));
		assert.ok(!isInSchemaDirectory(path.join(dirB, 'base.yml')));
		assert.ok(!isInSchemaDirectory(path.join(os.tmpdir(), 'infrahub-schemas-a-other', 'base.yml')));

		await config().update('schemaDirectory', dirB, vscode.ConfigurationTarget.Global);
		assert.ok(isInSchemaDirectory(path.join(dirB, 'base.yml')));
		assert.ok(!isInSchemaDirectory(path.join(dirA, 'base.yml')));
	});

	test('the Schema view watches the new folder and refreshes when the setting changes', async () => {
		const provider = new InfrahubSchemaProvider();
		const watcher = () => (provider as unknown as { schemaWatchers: vscode.FileSystemWatcher[] }).schemaWatchers[0];
		try {
			const before = watcher();
			let fired = 0;
			provider.onDidChangeTreeData(() => fired++);
			await config().update('schemaDirectory', dirB, vscode.ConfigurationTarget.Global);
			assert.ok(watcher());
			assert.notStrictEqual(watcher(), before);
			assert.strictEqual(fired, 1);
		} finally {
			provider.dispose();
		}
	});
});
