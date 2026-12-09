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

	test('schema visualizer page files are copied next to the bundle', () => {
		const webview = path.join(extensionRoot, 'dist', 'webview');
		assert.ok(fs.existsSync(path.join(webview, 'schema-visualizer.js')));
		assert.ok(fs.existsSync(path.join(webview, 'schema-visualizer.css')));
	});
});
