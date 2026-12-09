// The module 'vscode' contains the VS Code extensibility API
// Import the module and reference it with the alias vscode in your code below
import * as vscode from 'vscode';
import { YamlDefinitionProvider } from './YamlDefinitionProvider';
import { YamlDocumentSymbolProvider } from './YamlDocumentSymbolProvider';

// Import Tree Views
import { InfrahubServerTreeViewProvider, API_TIMEOUT_MS } from './treeview/InfrahubServerTreeViewProvider';
import { InfrahubYamlTreeItem, infrahubTreeViewProvider } from './treeview/infrahubYamlTreeViewProvider';
import { InfrahubSchemaProvider, InfrahubSchemaTreeItem } from './treeview/infrahubSchemaTreeViewProvider';

// Extension Utilities
import { openFileAtLocation, isInSchemaDirectory } from './common/infrahub';
import { InfrahubClient, InfrahubClientOptions } from 'infrahub-sdk';
import { executeInfrahubGraphQLQuery, checkAllSchemaFiles, loadAllSchemaFiles, checkSchemaFile, loadSchemaFile, runTransformCommand, visualizeSchemaCommand } from './common/commands';
import { newBranchCommand, deleteBranchCommand } from './common/commands';
import { InfrahubctlChecker } from './common/infrahubctlChecker';
import { getServers, withTimeout } from './common/utilities';
const INFRAHUB_SCHEMA_URL = 'https://schema.infrahub.app/infrahub/schema/latest.json';
let statusBar: vscode.StatusBarItem;
let infrahubctlStatusBar: vscode.StatusBarItem;
let infrahubctlChecker: InfrahubctlChecker;

// This method is called when your extension is activated
export function activate(context: vscode.ExtensionContext) {
	console.log('Starting Infrahub Extension');

	// Initialize infrahubctl checker
	infrahubctlChecker = new InfrahubctlChecker();

	// Check infrahubctl availability and store in extension context
	checkAndStoreInfrahubctlAvailability(context);

	// ===============================================
	// Register the definition provider for yaml files
	// ===============================================
	const yamlSelector: vscode.DocumentSelector = { language: 'yaml', scheme: 'file' };
	const provider = new YamlDefinitionProvider();
	context.subscriptions.push(
		vscode.languages.registerDefinitionProvider(yamlSelector, provider)
	);
	// ===============================================
	// Register the custom document symbol provider for YAML
	// ===============================================
	context.subscriptions.push(
		vscode.languages.registerDocumentSymbolProvider(
			yamlSelector,
			new YamlDocumentSymbolProvider()
		)
	);

	registerSchemaValidation();

	// ===============================================
	// Register custom treeviews
	// ===============================================
	const InfrahubServerTreeView = new InfrahubServerTreeViewProvider(context);
	const InfrahubYamlTreeViewProvider = new infrahubTreeViewProvider(context);
	const InfrahubSchemaTreeViewProvider = new InfrahubSchemaProvider();
	const serverTreeView = vscode.window.createTreeView('infrahubServerTreeView', { treeDataProvider: InfrahubServerTreeView });
	context.subscriptions.push(
		serverTreeView,
		vscode.window.registerTreeDataProvider('infrahubYamlTreeView', InfrahubYamlTreeViewProvider),
		vscode.window.registerTreeDataProvider('infrahubSchemaTreeView', InfrahubSchemaTreeViewProvider),
		InfrahubServerTreeView,
		InfrahubYamlTreeViewProvider,
		InfrahubSchemaTreeViewProvider,
	);
	// Only poll the servers while the Infrahub Servers view is visible
	const serverTreeTimer = setInterval(() => {
		if (serverTreeView.visible) {
			InfrahubServerTreeView.refresh();
		}
	}, 10000);
	context.subscriptions.push({ dispose: () => clearInterval(serverTreeTimer) });

	// ===============================================
	// Register custom commands
	// ===============================================
	context.subscriptions.push(
		vscode.commands.registerCommand('infrahub.checkAllSchemaFiles', async () => {
			await checkAllSchemaFiles();
		}),
	);
	context.subscriptions.push(
		vscode.commands.registerCommand('infrahub.loadAllSchemaFiles', async () => {
			await loadAllSchemaFiles();
		}),
	);
	context.subscriptions.push(
		vscode.commands.registerCommand('infrahub.checkSchemaFile', async (uri) => {
			const filePath = resolveSchemaFilePath(uri, 'check');
			if (filePath) {
				await checkSchemaFile(filePath);
			}
		}),
	);
	context.subscriptions.push(
		vscode.commands.registerCommand('infrahub.loadSchemaFile', async (uri) => {
			const filePath = resolveSchemaFilePath(uri, 'load');
			if (filePath) {
				await loadSchemaFile(filePath);
			}
		}),
	);
	context.subscriptions.push(
		vscode.commands.registerCommand('infrahub.newBranch', (serverItem) => {
			newBranchCommand(serverItem, InfrahubServerTreeView);
		})
	);
	context.subscriptions.push(
		vscode.commands.registerCommand('infrahub.deleteBranch', (serverItem) => {
			deleteBranchCommand(serverItem, InfrahubServerTreeView);
		})
	);
	context.subscriptions.push(
		vscode.commands.registerCommand('infrahub.editInfrahubYaml', (item) => {
			openFileAtLocation(item.filePath, item.lineNumber || 0);
		}),
	);
	context.subscriptions.push(
		vscode.commands.registerCommand('infrahub.editGqlQuery', (item) => {
			openFileAtLocation(item.gqlFilePath, 0);
		}),
	);
	context.subscriptions.push(
		vscode.commands.registerCommand('infrahub.executeGraphQLQuery', async (item: InfrahubYamlTreeItem) => {
			await executeInfrahubGraphQLQuery(item);
		}),
	);
	context.subscriptions.push(
		vscode.commands.registerCommand('infrahub.runTransform', async (item: InfrahubYamlTreeItem) => {
			await runTransformCommand(item);
		}),
	);
	context.subscriptions.push(
		vscode.commands.registerCommand('infrahub.visualizeSchema', async (serverItem) => {
			await visualizeSchemaCommand(context.extensionUri, serverItem);
		}),
	);
	context.subscriptions.push(
		vscode.commands.registerCommand('infrahub.showInfrahubctlGuidance', async () => {
			const guidance = await infrahubctlChecker.getInstallationGuidance();
			const installAction = 'View Installation Guide';
			const dismissAction = 'Dismiss';
			const result = await vscode.window.showWarningMessage(
				'infrahubctl is not available in your Python environment',
				{ modal: false },
				installAction,
				dismissAction
			);
			if (result === installAction) {
				vscode.env.openExternal(vscode.Uri.parse('https://docs.infrahub.app/python-sdk/guides/installation'));
			}
		}),
	);

	// ===============================================
	// Status Bar
	// ===============================================
	statusBar = vscode.window.createStatusBarItem(vscode.StatusBarAlignment.Left, 100);
	statusBar.text = 'Infrahub';
	statusBar.tooltip = 'Infrahub Server';
	statusBar.show();
	context.subscriptions.push(statusBar);
	updateServerInfo();
	const serverInfoTimer = setInterval(() => updateServerInfo(), 10000);
	context.subscriptions.push({ dispose: () => clearInterval(serverInfoTimer) });

	// Create infrahubctl status bar
	infrahubctlStatusBar = vscode.window.createStatusBarItem(vscode.StatusBarAlignment.Left, 99);
	context.subscriptions.push(infrahubctlStatusBar);
	updateInfrahubctlStatus();
	// Re-check infrahubctl status every 30 seconds (matches the checker's cache duration)
	const infrahubctlTimer = setInterval(() => updateInfrahubctlStatus(), 30000);
	context.subscriptions.push({ dispose: () => clearInterval(infrahubctlTimer) });
}

/**
 * Asks the Red Hat YAML extension to validate the YAML files under `schemaDirectory` against the
 * Infrahub schema. The setting is read for each file, so a change to it applies without a reload
 * and no `yaml.schemas` setting is written.
 */
async function registerSchemaValidation(): Promise<void> {
	try {
		const yamlApi = await vscode.extensions.getExtension('redhat.vscode-yaml')?.activate();
		yamlApi?.registerContributor(
			'infrahub',
			(resource: string) => {
				const uri = vscode.Uri.parse(resource);
				return uri.scheme === 'file' && isInSchemaDirectory(uri.fsPath) ? INFRAHUB_SCHEMA_URL : undefined;
			},
			// Only called for URIs with the 'infrahub' scheme, which this contributor never returns
			() => '',
		);
	} catch (error) {
		console.error('Failed to register schema validation with the YAML extension:', error);
	}
}

/**
 * Returns the schema file a command runs on: the explorer item, the schema tree item or the active editor.
 * Shows a warning and returns undefined when there is none.
 */
function resolveSchemaFilePath(uri: unknown, action: 'check' | 'load'): string | undefined {
	let filePath: string | undefined;
	if (uri instanceof vscode.Uri) {
		filePath = uri.fsPath;
	} else if (uri instanceof InfrahubSchemaTreeItem) {
		filePath = uri.filePath;
	} else {
		filePath = vscode.window.activeTextEditor?.document.uri.fsPath;
	}
	if (!filePath) {
		vscode.window.showWarningMessage(`No file selected or active to ${action} schema.`);
	}
	return filePath;
}

// True while a status bar version request is waiting, so the timer does not start another one
let serverInfoPending = false;

async function updateServerInfo(): Promise<void> {
	if (serverInfoPending) {
		return;
	}
	const servers = getServers();
	const firstServer = servers.length > 0 ? servers[0] : null;
	if (!firstServer || !firstServer.address) {
		statusBar.text = 'Infrahub: No server set';
		statusBar.backgroundColor = new vscode.ThemeColor('statusBar.noFolderBackground');
		return;
	}
	serverInfoPending = true;
	try {
		const options: InfrahubClientOptions = { address: firstServer.address };
		if (firstServer.api_token) {
			options.token = firstServer.api_token;
		}
		if (firstServer.tls_insecure) {
			options.tls = { rejectUnauthorized: false };
		}
		const client = new InfrahubClient(options);
		const version = await withTimeout(client.getVersion(), API_TIMEOUT_MS, `Timeout after ${API_TIMEOUT_MS}ms`);
		statusBar.text = `Infrahub: v${version} (${firstServer.name})`;
		statusBar.backgroundColor = new vscode.ThemeColor('statusBar.background');
	} catch (err) {
		statusBar.text = 'Infrahub: Server unreachable';
		statusBar.backgroundColor = new vscode.ThemeColor('statusBarItem.errorBackground');
	} finally {
		serverInfoPending = false;
	}
}

/**
 * Checks infrahubctl availability and stores the result in extension context.
 */
async function checkAndStoreInfrahubctlAvailability(context: vscode.ExtensionContext): Promise<void> {
	try {
		const result = await infrahubctlChecker.checkInfrahubctlAvailability();
		context.globalState.update('infrahubctlAvailable', result.isAvailable);
		context.globalState.update('infrahubctlCheckResult', result);
		console.log('Infrahubctl available:', result.isAvailable);
	} catch (error) {
		console.error('Failed to check infrahubctl availability:', error);
		context.globalState.update('infrahubctlAvailable', false);
	}
}

/**
 * Updates the infrahubctl status bar based on availability.
 */
async function updateInfrahubctlStatus(): Promise<void> {
	const config = vscode.workspace.getConfiguration('infrahub-vscode');
	const showWarnings = config.get<boolean>('showInfrahubctlWarnings', true);

	if (!showWarnings) {
		infrahubctlStatusBar.hide();
		return;
	}

	try {
		const result = await infrahubctlChecker.checkInfrahubctlAvailability();

		if (!result.isAvailable) {
			infrahubctlStatusBar.text = '$(warning) infrahubctl missing';
			infrahubctlStatusBar.tooltip = `infrahubctl not found\n${result.errorMessage || ''}\n\nClick for installation guidance`;
			infrahubctlStatusBar.backgroundColor = new vscode.ThemeColor('statusBarItem.warningBackground');
			infrahubctlStatusBar.command = 'infrahub.showInfrahubctlGuidance';
			infrahubctlStatusBar.show();
		} else {
			infrahubctlStatusBar.hide();
		}
	} catch (error) {
		console.error('Failed to update infrahubctl status:', error);
		infrahubctlStatusBar.text = '$(warning) infrahubctl check failed';
		infrahubctlStatusBar.tooltip = 'Failed to check infrahubctl availability';
		infrahubctlStatusBar.backgroundColor = new vscode.ThemeColor('statusBarItem.errorBackground');
		infrahubctlStatusBar.show();
	}
}

// This method is called when your extension is deactivated
export function deactivate() {}
