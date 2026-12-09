import * as assert from 'assert';
import * as vscode from 'vscode';
import { withTimeout } from '../common/utilities';
import { InfrahubServerTreeViewProvider } from '../treeview/InfrahubServerTreeViewProvider';

suite('withTimeout', () => {
	test('rejects with the message when the promise does not settle in time', async () => {
		await assert.rejects(withTimeout(new Promise(() => {}), 10, 'too slow'), /too slow/);
	});

	test('clears its timer when the promise settles first', async () => {
		const original = global.clearTimeout;
		let cleared = 0;
		global.clearTimeout = ((t?: NodeJS.Timeout) => { cleared++; original(t); }) as typeof clearTimeout;
		try {
			assert.strictEqual(await withTimeout(Promise.resolve(42), 60000, 'too slow'), 42);
		} finally {
			global.clearTimeout = original;
		}
		assert.strictEqual(cleared, 1);
	});
});

suite('InfrahubServerTreeViewProvider', () => {
	const config = () => vscode.workspace.getConfiguration('infrahub-vscode');
	const subscriptions: vscode.Disposable[] = [];
	let provider: InfrahubServerTreeViewProvider;
	const clients = () => (provider as unknown as { clients: Map<string, unknown> }).clients;

	setup(async () => {
		await config().update('servers', [{ name: 'a', address: 'http://127.0.0.1:1' }], vscode.ConfigurationTarget.Global);
		provider = new InfrahubServerTreeViewProvider({ subscriptions } as unknown as vscode.ExtensionContext);
	});

	teardown(async () => {
		provider.dispose();
		subscriptions.splice(0).forEach(d => d.dispose());
		await config().update('servers', undefined, vscode.ConfigurationTarget.Global);
	});

	test('keeps the same clients on refresh', () => {
		const before = clients().get('a');
		provider.refresh();
		assert.ok(before);
		assert.strictEqual(clients().get('a'), before);
	});

	test('rebuilds the clients when the servers setting changes', async () => {
		const before = clients().get('a');
		await config().update('servers', [{ name: 'a', address: 'http://127.0.0.1:2' }], vscode.ConfigurationTarget.Global);
		assert.ok(clients().get('a'));
		assert.notStrictEqual(clients().get('a'), before);
	});

	test('stops firing change events after dispose', () => {
		let fired = 0;
		provider.onDidChangeTreeData(() => fired++);
		provider.refresh();
		provider.dispose();
		provider.refresh();
		assert.strictEqual(fired, 1);
	});
});
