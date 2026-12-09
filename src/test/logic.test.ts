import * as assert from 'assert';
import * as fs from 'fs';
import * as os from 'os';
import * as path from 'path';
import * as vscode from 'vscode';
import { castVariableValue, parseGraphQLQuery, promptForVariables, validateVariableValue } from '../common/infrahub';
import { escapeHtml, substituteEnvVariables } from '../common/utilities';
import { buildTransformCommandArgs } from '../common/commands';

suite('parseGraphQLQuery', () => {
	let dir: string;
	suiteSetup(() => { dir = fs.mkdtempSync(path.join(os.tmpdir(), 'infrahub-test-')); });
	suiteTeardown(() => fs.rmSync(dir, { recursive: true, force: true }));

	async function parse(query: string) {
		const file = path.join(dir, 'query.gql');
		fs.writeFileSync(file, query);
		return parseGraphQLQuery(file);
	}

	test('splits required and optional variables and unwraps list types', async () => {
		const vars = await parse('query Q($name: String!, $limit: Int, $ids: [ID!]!, $tags: [String]) { x }');
		assert.deepStrictEqual(vars, {
			required: [{ name: 'name', type: 'String' }, { name: 'ids', type: 'ID' }],
			optional: [{ name: 'limit', type: 'Int' }, { name: 'tags', type: 'String' }],
		});
	});

	test('returns empty lists for a query without variables', async () => {
		assert.deepStrictEqual(await parse('query { x }'), { required: [], optional: [] });
	});

	test('collects variables from every operation in the file', async () => {
		const vars = await parse('query A($a: Int!) { x }\nquery B($b: Boolean) { y }\nfragment F on T { z }');
		assert.deepStrictEqual(vars, { required: [{ name: 'a', type: 'Int' }], optional: [{ name: 'b', type: 'Boolean' }] });
	});

	test('rejects an invalid query', async () => {
		await assert.rejects(parse('query {'));
	});
});

suite('castVariableValue', () => {
	test('Int', () => {
		assert.strictEqual(castVariableValue('Int', '42'), 42);
		assert.strictEqual(castVariableValue('Int', '-7'), -7);
	});
	test('Float', () => {
		assert.strictEqual(castVariableValue('Float', '1.5'), 1.5);
	});
	test('Boolean', () => {
		assert.strictEqual(castVariableValue('Boolean', 'true'), true);
		assert.strictEqual(castVariableValue('Boolean', 'TRUE'), true);
		assert.strictEqual(castVariableValue('Boolean', 'false'), false);
		assert.strictEqual(castVariableValue('Boolean', 'yes'), false);
	});
	test('String, ID and custom scalars are passed through', () => {
		assert.strictEqual(castVariableValue('String', '42'), '42');
		assert.strictEqual(castVariableValue('ID', 'abc'), 'abc');
		assert.strictEqual(castVariableValue('DateTime', '2024-01-01'), '2024-01-01');
	});
});

suite('${env:VAR} substitution', () => {
	const substitute = substituteEnvVariables;
	const saved = { ...process.env };
	teardown(() => { process.env = { ...saved }; });

	test('replaces set variables, including several in one value', () => {
		process.env.INFRAHUB_TEST_HOST = 'infrahub.local';
		process.env.INFRAHUB_TEST_PORT = '8000';
		assert.strictEqual(substitute('http://${env:INFRAHUB_TEST_HOST}:${env:INFRAHUB_TEST_PORT}'), 'http://infrahub.local:8000');
	});
	test('replaces an unset variable with an empty string', () => {
		delete process.env.INFRAHUB_TEST_UNSET;
		assert.strictEqual(substitute('token-${env:INFRAHUB_TEST_UNSET}'), 'token-');
	});
	test('leaves values without a placeholder unchanged', () => {
		assert.strictEqual(substitute('plain-token'), 'plain-token');
		assert.strictEqual(substitute('$INFRAHUB_TEST_HOST'), '$INFRAHUB_TEST_HOST');
	});
});

suite('escapeHtml', () => {
	test('escapes the five HTML special characters', () => {
		assert.strictEqual(escapeHtml(`<a href="x" title='y'>&</a>`), '&lt;a href=&quot;x&quot; title=&#039;y&#039;&gt;&amp;&lt;/a&gt;');
	});
	test('escapes & first so existing entities are escaped, not kept', () => {
		assert.strictEqual(escapeHtml('&lt;'), '&amp;lt;');
	});
	test('leaves plain text unchanged', () => {
		assert.strictEqual(escapeHtml('device router01'), 'device router01');
	});
});

suite('Run Transform command line', () => {
	test('jinja transforms use render', () => {
		assert.deepStrictEqual(buildTransformCommandArgs('jinja', 'my_template', [], 'main'), ['render', 'my_template', '--branch', 'main']);
	});
	test('python transforms use transform', () => {
		assert.deepStrictEqual(buildTransformCommandArgs('python', 'my_transform', [], 'main'), ['transform', 'my_transform', '--branch', 'main']);
	});
	test('variables go between the name and the branch, in order', () => {
		assert.deepStrictEqual(
			buildTransformCommandArgs('python', 'my_transform', ['site=nyc', 'device=router01'], 'feature-1'),
			['transform', 'my_transform', 'site=nyc', 'device=router01', '--branch', 'feature-1'],
		);
	});
	test('a value with spaces or quotes stays one argument', () => {
		assert.deepStrictEqual(
			buildTransformCommandArgs('jinja', 'my_template', ['name=a b "c"'], 'it\'s $(x)'),
			['render', 'my_template', 'name=a b "c"', '--branch', 'it\'s $(x)'],
		);
	});
	test('an unknown transform type returns undefined', () => {
		assert.strictEqual(buildTransformCommandArgs('other', 'x', [], 'main'), undefined);
	});
});

suite('validateVariableValue', () => {
	test('an empty value is rejected only for a required variable', () => {
		assert.ok(validateVariableValue('String', '', true));
		assert.strictEqual(validateVariableValue('String', '', false), undefined);
		assert.strictEqual(validateVariableValue('Int', '', false), undefined);
	});
	test('Int accepts only whole numbers', () => {
		assert.strictEqual(validateVariableValue('Int', '-7', true), undefined);
		assert.ok(validateVariableValue('Int', 'abc', true));
		assert.ok(validateVariableValue('Int', '1.5', true));
	});
	test('Float accepts only numbers', () => {
		assert.strictEqual(validateVariableValue('Float', '1.5', true), undefined);
		assert.ok(validateVariableValue('Float', 'abc', false));
		assert.ok(validateVariableValue('Float', ' ', false));
	});
	test('other types accept any text', () => {
		assert.strictEqual(validateVariableValue('String', 'abc', true), undefined);
	});
});

suite('promptForVariables', () => {
	const original = vscode.window.showInputBox;
	teardown(() => { (vscode.window as any).showInputBox = original; });

	function answer(values: (string | undefined)[]) {
		(vscode.window as any).showInputBox = async () => values.shift();
	}

	test('leaves out optional variables left empty', async () => {
		answer(['', '5']);
		const result = await promptForVariables([{ name: 'name', type: 'String' }, { name: 'limit', type: 'Int' }]);
		assert.deepStrictEqual(result, { limit: 5 });
	});
	test('returns undefined when a prompt is cancelled', async () => {
		answer([undefined]);
		assert.strictEqual(await promptForVariables([{ name: 'name', type: 'String' }], true), undefined);
	});
});
