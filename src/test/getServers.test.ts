import * as assert from 'assert';
import * as vscode from 'vscode';
import { getServers } from '../common/utilities';

suite('getServers', () => {
	const config = () => vscode.workspace.getConfiguration('infrahub-vscode');

	teardown(async () => {
		await config().update('servers', undefined, vscode.ConfigurationTarget.Global);
		delete process.env.INFRAHUB_TEST_TOKEN;
		delete process.env.INFRAHUB_TEST_HOST;
	});

	test('resolves ${env:VAR} in address and api_token', async () => {
		process.env.INFRAHUB_TEST_TOKEN = 'secret';
		process.env.INFRAHUB_TEST_HOST = 'infrahub.example';
		await config().update('servers', [{
			name: 'test',
			address: 'https://${env:INFRAHUB_TEST_HOST}:8000',
			api_token: '${env:INFRAHUB_TEST_TOKEN}',
		}], vscode.ConfigurationTarget.Global);

		const [server] = getServers();
		assert.strictEqual(server.address, 'https://infrahub.example:8000');
		assert.strictEqual(server.api_token, 'secret');
		assert.strictEqual(server.name, 'test');
	});
});
