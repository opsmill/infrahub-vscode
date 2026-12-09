// Bundles the extension into dist/extension.js and copies the schema
// visualizer page files into dist/webview, so the package needs no node_modules.
// See https://code.visualstudio.com/api/working-with-extensions/bundling-extension
const esbuild = require('esbuild');
const fs = require('fs');
const path = require('path');

const production = process.argv.includes('--production');

async function main() {
	await esbuild.build({
		entryPoints: ['src/extension.ts'],
		bundle: true,
		format: 'cjs',
		minify: production,
		sourcemap: !production,
		sourcesContent: false,
		platform: 'node',
		target: 'node20',
		outfile: 'dist/extension.js',
		external: ['vscode'],
		logLevel: 'warning',
	});

	fs.cpSync(
		path.join('node_modules', 'infrahub-schema-visualizer', 'dist', 'webview'),
		path.join('dist', 'webview'),
		{ recursive: true, dereference: true },
	);
}

main().catch((err) => {
	console.error(err);
	process.exit(1);
});
