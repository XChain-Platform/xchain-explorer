// Copyright © 2025–2026 Dankest, LLC
// Based on XChain Platform by Dankest, LLC – https://dankest.llc
//
// SPDX-License-Identifier: AGPL-3.0-or-later
//
// This file is part of XChain Platform. Licensed under the GNU Affero
// General Public License v3.0 or later; see LICENSE.md. A commercial
// license (without AGPL source-disclosure terms) is available -
// contact legal@dankest.llc.

import { spawn } from 'node:child_process';
import { readFile } from 'node:fs/promises';
import { dirname, join } from 'node:path';
import { ensureWalletKit } from './walletKit.mjs';

const COMMANDS = {
    build: { packageName: 'vite', binName: 'vite', args: ['build'], config: 'vite.config.mjs', configLoader: true },
    preview: { packageName: 'vite', binName: 'vite', args: ['preview'], config: 'vite.config.mjs', configLoader: true },
    test: { packageName: 'vitest', binName: 'vitest', args: ['run'], config: 'vitest.config.mjs', configLoader: true },
    e2e: { packageName: '@playwright/test', binName: 'playwright', args: ['test'], config: 'test/e2e/playwright.config.mjs' },
};

async function packageBin(walletDir, packageName, binName) {
    const packageFile = join(walletDir, 'node_modules', packageName, 'package.json');
    const manifest = JSON.parse(await readFile(packageFile, 'utf8'));
    const relativeBin = typeof manifest.bin === 'string' ? manifest.bin : manifest.bin?.[binName];
    if (!relativeBin) throw new Error(`${packageName} does not provide the ${binName} command`);
    return join(dirname(packageFile), relativeBin);
}

function e2eArguments(args) {
    const forwarded = [];
    let acceptance = false;
    let base;
    for (let index = 0; index < args.length; index += 1) {
        const argument = args[index];
        if (argument === '--acceptance') {
            acceptance = true;
        } else if (argument === '--base') {
            base = args[index + 1];
            if (!base) throw new Error('--base requires a URL');
            index += 1;
        } else {
            forwarded.push(argument);
        }
    }
    if (acceptance) forwarded.push('web/test/e2e/acceptance.spec.mjs');
    return { args: forwarded, base };
}

async function main() {
    const [name, ...requestedArgs] = process.argv.slice(2);
    const command = COMMANDS[name];
    if (!command) {
        throw new Error('usage: node web/tools/run.mjs <build|test|preview|e2e> [args]');
    }
    const kit = await ensureWalletKit();
    const parsed = name === 'e2e' ? e2eArguments(requestedArgs) : { args: requestedArgs };
    const executable = await packageBin(kit.walletDir, command.packageName, command.binName);
    const config = join(kit.webDir, command.config);
    const loaderArgs = command.configLoader ? ['--configLoader', 'runner'] : [];
    const args = [executable, ...command.args, '--config', config, ...loaderArgs, ...parsed.args];
    const env = { ...process.env };
    if (parsed.base) env.E2E_BASE = parsed.base;
    const child = spawn(process.execPath, args, {
        cwd: kit.explorerDir,
        env,
        stdio: 'inherit',
    });
    child.on('error', (error) => {
        process.stderr.write(`${name}: ${error.message}\n`);
        process.exitCode = 2;
    });
    child.on('close', (code, signal) => {
        process.exitCode = code ?? (signal ? 1 : 0);
    });
}

main().catch((error) => {
    process.stderr.write(`${error.message}\n`);
    process.exitCode = 2;
});
