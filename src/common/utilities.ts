import * as vscode from 'vscode';
import { InfrahubClient, InfrahubClientOptions } from 'infrahub-sdk';
import { InfrahubctlChecker } from './infrahubctlChecker';
import type { InfrahubServer } from '../treeview/InfrahubServerTreeViewProvider';

/**
 * Checks if a file exists at the given URI using the VS Code workspace API.
 * @param uri The URI of the file to check.
 * @returns Promise resolving to true if the file exists, false otherwise.
 */
export async function fileExists(uri: vscode.Uri): Promise<boolean> {
    try {
        await vscode.workspace.fs.stat(uri);
        return true;
    } catch (err) {
        return false;
    }
}

/**
 * Escapes HTML special characters for safe rendering.
 */
export function escapeHtml(unsafe: string): string {
    return unsafe
        .replace(/&/g, "&amp;")
        .replace(/</g, "&lt;")
        .replace(/>/g, "&gt;")
        .replace(/"/g, "&quot;")
        .replace(/'/g, "&#039;");
}

/**
 * Shows an error message and logs the error to the console.
 */
export function showError(message: string, error?: unknown) {
    vscode.window.showErrorMessage(message);
    if (error) {
        console.error(message, error);
    }
}

/**
 * Shows an information message.
 */
export function showInfo(message: string) {
    vscode.window.showInformationMessage(message);
}

/**
 * Shows a modal warning message and returns true if confirmed.
 */
export async function showConfirm(message: string, confirmText: string, cancelText: string = 'Cancel'): Promise<boolean> {
    const result = await vscode.window.showWarningMessage(message, { modal: true }, confirmText, cancelText);
    return result === confirmText;
}

/**
 * Prompts for branch selection and runs an infrahubctl schema command (check/load) on the target path.
 */
export async function promptBranchAndRunInfrahubctl(
    action: 'check' | 'load',
    targetPath: string,
    cwd?: string
) {
    const selectedBranch = await getBranchPrompt();
    if (!selectedBranch) {
        vscode.window.showInformationMessage(`Schema ${action} cancelled: No branch selected.`);
        return;
    }
    const commandArgs = ['schema', action, targetPath, '--branch', selectedBranch.branch.name];
    await runInfrahubctlInTerminal(commandArgs, `Running: infrahubctl ${commandArgs.join(' ')}`, selectedBranch, cwd);
}


/**
 * Builds the environment for an infrahubctl run: a copy of the extension host environment with
 * INFRAHUB_API_TOKEN, INFRAHUB_ADDRESS and INFRAHUB_TLS_INSECURE set from the selected server only.
 * An INFRAHUB_API_TOKEN inherited from the shell is removed, so another server's token is never sent.
 */
export function buildInfrahubctlEnv(
    selectedBranch?: { serverAddress?: string, token?: string },
    baseEnv: NodeJS.ProcessEnv = process.env
): { [key: string]: string } {
    const env: { [key: string]: string } = {};
    for (const [key, val] of Object.entries(baseEnv)) {
        if (typeof val === 'string') {
            env[key] = val;
        }
    }
    delete env['INFRAHUB_API_TOKEN'];
    if (selectedBranch?.token) {
        env['INFRAHUB_API_TOKEN'] = selectedBranch.token;
    }
    if (selectedBranch?.serverAddress) {
        env['INFRAHUB_ADDRESS'] = selectedBranch.serverAddress;
        // Turn off certificate checks for this terminal only, never for the extension host.
        // getServers() resolves ${env:VAR_NAME}, so the address matches the one the user selected.
        if (getServers().some(s => s.address === selectedBranch.serverAddress && s.tls_insecure === true)) {
            env['INFRAHUB_TLS_INSECURE'] = 'true';
        }
    }
    return env;
}

/**
 * Runs an infrahubctl command in a VS Code terminal, using the infrahubctlPath setting or the active Python environment.
 * The command runs as a task with a ProcessExecution, so no shell parses it: each entry in
 * commandArgs reaches infrahubctl as one literal argument, whatever shell the user has.
 * Each run gets a new environment, so a changed token or address applies to the next command.
 * Sets INFRAHUB_API_TOKEN and INFRAHUB_ADDRESS from the selected branch.
 * Runs in cwd when given, such as the workspace folder of the file the command is about.
 * Optionally shows a notification.
 */
export async function runInfrahubctlInTerminal(
    commandArgs: string[],
    notification?: string,
    selectedBranch?: { serverAddress?: string, token?: string },
    cwd?: string
) {
    try {
        const env = buildInfrahubctlEnv(selectedBranch);

        // Resolve infrahubctl the same way as the availability check (honours infrahub-vscode.infrahubctlPath)
        const infrahubctlPath = (await new InfrahubctlChecker().getInfrahubctlPath()) ?? 'infrahubctl';
        console.log('Using infrahubctl at:', infrahubctlPath);

        // Use server address for terminal uniqueness
        const terminalName = `Infrahubctl-${selectedBranch?.serverAddress || 'default'}`;

        // Run infrahubctl directly, without a shell, in a shared task terminal
        const task = new vscode.Task(
            { type: 'infrahubctl' },
            vscode.TaskScope.Workspace,
            terminalName,
            'infrahub',
            new vscode.ProcessExecution(infrahubctlPath, commandArgs, { env, cwd })
        );
        task.presentationOptions = { reveal: vscode.TaskRevealKind.Always, panel: vscode.TaskPanelKind.Shared, clear: true };
        await vscode.tasks.executeTask(task);

        if (notification) {
            vscode.window.showInformationMessage(notification);
        }
    } catch (error) {
        const errorMessage = error instanceof Error ? error.message : 'Unknown error';

        // Check if this might be an infrahubctl not found error
        if (errorMessage.includes('not found') || errorMessage.includes('command not found')) {
            const checker = new InfrahubctlChecker();
            const guidance = await checker.getInstallationGuidance();

            const installAction = 'Installation Guide';
            const result = await vscode.window.showErrorMessage(
                `Failed to run infrahubctl command: ${errorMessage}

This usually means infrahubctl is not installed or not available in your Python environment.`,
                installAction,
                'Dismiss'
            );

            if (result === installAction) {
                vscode.window.showInformationMessage(guidance, { modal: true });
            }
        } else {
            vscode.window.showErrorMessage(`Failed to run infrahubctl command in terminal: ${errorMessage}`);
        }

        console.error('Terminal error:', error);
    }
}

/**
 * Branch prompt result including server info
 */
export interface BranchPromptResult {
    client: InfrahubClient;
    branch: any;
    serverName: string;
    serverAddress: string;
    token?: string;
}

/**
 * Prompts the user to select an Infrahub server and branch.
 * If serverItem is provided (with client), skips server selection.
 * Returns both the InfrahubClient, branch object, and server info.
 */
export async function getBranchPrompt(serverItem?: { client: InfrahubClient; name?: string; url?: string; token?: string }): Promise<BranchPromptResult | undefined> {
    let client: InfrahubClient;
    let serverName: string = 'Unknown Server';
    let serverAddress: string = '';
    let token: string | undefined;

    if (serverItem && serverItem.client) {
        client = serverItem.client;
        // Get server info from the serverItem (tree view item has name and url properties)
        serverName = serverItem.name || 'Unknown Server';
        serverAddress = serverItem.url || '';
        token = serverItem.token;
    } else {
        const serverResult = await getServerPrompt();
        if (!serverResult) {
            return;
        }
        client = serverResult.client;
        serverName = serverResult.serverName;
        serverAddress = serverResult.serverAddress;
        token = serverResult.token;
    }
    let branches: any = [];
    try {
        branches = await client.branch.all();
    } catch (err) {
        showError('Failed to fetch branches.', err);
        return;
    }
    const branchArray = Object.values(branches).filter((b: any) => b && typeof b === 'object');
    if (!branchArray.length) {
        showError('No branches found for this server.');
        return;
    }
    const pick = await vscode.window.showQuickPick(
        branchArray.map((b: any) => ({ label: b.name, description: b.description || '', branch: b })),
        { placeHolder: 'Select branch' }
    );
    if (!pick) {
        showInfo('Branch selection cancelled.');
        return;
    }
    return { client, branch: pick.branch, serverName, serverAddress, token };
}

/**
 * Server info returned from getServerPrompt
 */
export interface ServerPromptResult {
    client: InfrahubClient;
    serverName: string;
    serverAddress: string;
    token?: string;
}

/**
 * Replaces each `${env:VAR_NAME}` in a value with that environment variable, or '' when it is not set.
 */
export function substituteEnvVariables(value: string): string {
    return value.replace(/\$\{env:([A-Za-z0-9_]+)\}/g, (_, envVar) => process.env[envVar] || '');
}

/**
 * Returns the configured Infrahub servers with `${env:VAR_NAME}` resolved in `address` and `api_token`.
 */
export function getServers(): InfrahubServer[] {
    const servers = vscode.workspace.getConfiguration('infrahub-vscode').get<InfrahubServer[]>('servers', []);
    return servers.map(server => ({
        ...server,
        address: typeof server.address === 'string' ? substituteEnvVariables(server.address) : server.address,
        api_token: typeof server.api_token === 'string' ? substituteEnvVariables(server.api_token) : server.api_token,
    }));
}

/**
 * Prompts the user to select an Infrahub server from configuration.
 * Returns an InfrahubClient for the selected server along with server info.
 */
export async function getServerPrompt(): Promise<ServerPromptResult | undefined> {
    const servers = getServers();
    if (!servers.length) {
        showError('No Infrahub servers configured.');
        return;
    }
    const pick = await vscode.window.showQuickPick(
        servers.map(s => ({ label: s.name, description: s.address, server: s })),
        { placeHolder: 'Select Infrahub server' }
    );
    if (!pick) {
        showInfo('Server selection cancelled.');
        return;
    }
    const options: InfrahubClientOptions = { address: pick.server.address };
    if (pick.server.api_token) {
        options.token = pick.server.api_token;
    }
    if (pick.server.tls_insecure) {
        options.tls = { rejectUnauthorized: false };
    }
    return {
        client: new InfrahubClient(options),
        serverName: pick.server.name,
        serverAddress: pick.server.address,
        token: pick.server.api_token
    };
}

/**
 * Checks if infrahubctl is available before running commands.
 * Shows a warning dialog with installation guidance if not available.
 * Returns true if available or user chooses to continue anyway.
 */
export async function checkInfrahubctlBeforeCommand(): Promise<boolean> {
    const config = vscode.workspace.getConfiguration('infrahub-vscode');
    const showWarnings = config.get<boolean>('showInfrahubctlWarnings', true);

    if (!showWarnings) {
        return true; // Skip check if warnings are disabled
    }

    const checker = new InfrahubctlChecker();
    const result = await checker.checkInfrahubctlAvailability();

    if (result.isAvailable) {
        return true;
    }

    // Show warning dialog
    const guidance = await checker.getInstallationGuidance();
    const installAction = 'Install Guide';
    const continueAction = 'Continue Anyway';
    const cancelAction = 'Cancel';

    const choice = await vscode.window.showWarningMessage(
        `infrahubctl is required for this operation but was not found.

${result.errorMessage || 'Not found in Python environment'}

This command may fail without infrahubctl installed.`,
        { modal: true },
        installAction,
        continueAction,
        cancelAction
    );

    if (choice === installAction) {
        // Show detailed guidance
        const detailChoice = await vscode.window.showInformationMessage(
            guidance,
            { modal: true },
            'Open Documentation',
            'Continue Anyway',
            'Cancel'
        );

        if (detailChoice === 'Open Documentation') {
            vscode.env.openExternal(vscode.Uri.parse('https://docs.infrahub.app/python-sdk/guides/installation'));
            return false; // Don't continue
        }

        return detailChoice === 'Continue Anyway';
    }

    return choice === continueAction;
}

/**
 * Returns HTML for displaying GraphQL query results and variables.
 */
export function getGraphQLResultHtml(result: any, variables: any): string {
    return `
        <!DOCTYPE html>
        <html lang="en">
        <head>
            <meta charset="UTF-8">
            <meta http-equiv="Content-Security-Policy" content="default-src 'none'; style-src 'unsafe-inline';">
            <meta name="viewport" content="width=device-width, initial-scale=1.0">
            <title>Infrahub GraphQL Result</title>
            <style>
                body { font-family: monospace; padding: 1em; background: #1e1e1e; color: #d4d4d4; }
                pre { white-space: pre-wrap; word-break: break-all; }
                h2 { margin-top: 2em; }
            </style>
        </head>
        <body>
            <h2>Variables</h2>
            <pre>${escapeHtml(JSON.stringify(variables, null, 2))}</pre>
            <h2>GraphQL Query Result</h2>
            <pre>${escapeHtml(JSON.stringify(result, null, 2))}</pre>
        </body>
        </html>
    `;
}
/**
 * Rejects with errorMessage if the promise does not settle within ms milliseconds.
 * The timer is cleared as soon as the promise settles.
 */
export function withTimeout<T>(promise: Promise<T>, ms: number, errorMessage: string): Promise<T> {
    let timer: NodeJS.Timeout | undefined;
    const timeout = new Promise<never>((_, reject) => {
        timer = setTimeout(() => reject(new Error(errorMessage)), ms);
    });
    return Promise.race([promise, timeout]).finally(() => clearTimeout(timer));
}
