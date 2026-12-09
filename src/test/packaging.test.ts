import * as assert from 'assert';
import * as fs from 'fs';
import * as path from 'path';

// The tests run from out/test, two levels below the extension root.
const extensionRoot = path.join(__dirname, '..', '..');

suite('Packaging', () => {
	test('package.json main points to the esbuild bundle', () => {
		const manifest = JSON.parse(fs.readFileSync(path.join(extensionRoot, 'package.json'), 'utf8'));
		assert.strictEqual(manifest.main, './dist/extension.js');
		assert.ok(fs.existsSync(path.join(extensionRoot, manifest.main)));
	});

	test('the esbuild bundle loads and exports activate and deactivate', () => {
		// Catches modules the bundle leaves out, which the tests compiled by tsc would not notice
		const bundle = require(path.join(extensionRoot, 'dist', 'extension.js'));
		assert.strictEqual(typeof bundle.activate, 'function');
		assert.strictEqual(typeof bundle.deactivate, 'function');
	});

	test('schema visualizer page files are copied next to the bundle', () => {
		const webview = path.join(extensionRoot, 'dist', 'webview');
		assert.ok(fs.existsSync(path.join(webview, 'schema-visualizer.js')));
		assert.ok(fs.existsSync(path.join(webview, 'schema-visualizer.css')));
	});
});
