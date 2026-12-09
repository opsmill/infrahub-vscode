import * as assert from 'assert';
import * as vscode from 'vscode';
import { buildInfrahubctlEnv } from '../common/utilities';

suite('buildInfrahubctlEnv', () => {
	const config = () => vscode.workspace.getConfiguration('infrahub-vscode');

	teardown(async () => {
		await config().update('servers', undefined, vscode.ConfigurationTarget.Global);
		delete process.env.INFRAHUB_TEST_HOST;
	});

	test('sets INFRAHUB_TLS_INSECURE when the server address uses ${env:VAR}', async () => {
		process.env.INFRAHUB_TEST_HOST = 'https://infrahub.local';
		await config().update('servers', [{
			name: 'test',
			address: '${env:INFRAHUB_TEST_HOST}',
			tls_insecure: true,
		}], vscode.ConfigurationTarget.Global);

		const env = buildInfrahubctlEnv({ serverAddress: 'https://infrahub.local' }, {});
		assert.strictEqual(env.INFRAHUB_TLS_INSECURE, 'true');
		assert.strictEqual(env.INFRAHUB_ADDRESS, 'https://infrahub.local');
	});

	test('does not set INFRAHUB_TLS_INSECURE for a server without tls_insecure', async () => {
		await config().update('servers', [{ name: 'test', address: 'https://infrahub.local' }], vscode.ConfigurationTarget.Global);

		const env = buildInfrahubctlEnv({ serverAddress: 'https://infrahub.local' }, {});
		assert.strictEqual(env.INFRAHUB_TLS_INSECURE, undefined);
	});

	test('removes an inherited INFRAHUB_API_TOKEN when the selected server has no token', () => {
		const env = buildInfrahubctlEnv({ serverAddress: 'https://test.local' }, { INFRAHUB_API_TOKEN: 'prod-token', PATH: '/usr/bin' });
		assert.strictEqual(env.INFRAHUB_API_TOKEN, undefined);
		assert.strictEqual(env.PATH, '/usr/bin');
	});

	test('uses the selected server token instead of an inherited one', () => {
		const env = buildInfrahubctlEnv({ serverAddress: 'https://test.local', token: 'test-token' }, { INFRAHUB_API_TOKEN: 'prod-token' });
		assert.strictEqual(env.INFRAHUB_API_TOKEN, 'test-token');
	});
});
