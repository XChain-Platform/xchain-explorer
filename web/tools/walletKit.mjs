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
import { constants } from 'node:fs';
import { access, lstat, mkdir, mkdtemp, readFile, rename, rm, symlink } from 'node:fs/promises';
import { dirname, isAbsolute, join, resolve } from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';

const toolsDir = dirname(fileURLToPath(import.meta.url));
export const webDir = resolve(toolsDir, '..');
export const explorerDir = resolve(webDir, '..');

export function resolveWalletDir() {
    const configured = process.env.XCHAIN_WALLET_DIR;
    if (!configured) return resolve(explorerDir, '../xchain-wallet');
    return isAbsolute(configured) ? configured : resolve(explorerDir, configured);
}

async function readPin() {
    const contents = await readFile(join(webDir, 'wallet-pin.json'), 'utf8');
    const pin = JSON.parse(contents).commit;
    if (!/^[0-9a-f]{40}$/.test(pin)) {
        throw new Error('wallet-pin.json must contain a full 40-character commit');
    }
    return pin;
}

function run(command, args, options = {}) {
    return new Promise((resolveRun, reject) => {
        const child = spawn(command, args, options);
        let stderr = '';
        child.stderr?.on('data', (chunk) => { stderr += chunk; });
        child.on('error', reject);
        child.on('close', (code) => resolveRun({ code, stderr: stderr.trim() }));
    });
}

async function requirePath(path, reason) {
    try {
        await access(path, constants.R_OK);
    } catch {
        throw new Error(reason);
    }
}

async function verifyWallet(walletDir, pin) {
    await requirePath(join(walletDir, '.git'), `wallet checkout is missing at ${walletDir}`);
    await requirePath(
        join(walletDir, 'node_modules/react/package.json'),
        `wallet dependencies are missing at ${join(walletDir, 'node_modules')}`,
    );
    const result = await run('git', ['-C', walletDir, 'cat-file', '-e', `${pin}^{commit}`], {
        stdio: ['ignore', 'ignore', 'pipe'],
    });
    if (result.code !== 0) {
        throw new Error(`wallet commit ${pin} is missing from ${walletDir}`);
    }
}

async function extractKit(walletDir, pin, destination) {
    const kitRoot = dirname(destination);
    await mkdir(kitRoot, { recursive: true });
    const temporary = await mkdtemp(join(kitRoot, '.extract-'));
    const archive = spawn(
        'git',
        ['-C', walletDir, 'archive', pin, 'packages/core/src', 'themes'],
        { stdio: ['ignore', 'pipe', 'pipe'] },
    );
    let archiveError = '';
    archive.stderr.on('data', (chunk) => { archiveError += chunk; });
    const archiveDone = new Promise((done, reject) => {
        archive.on('error', reject);
        archive.on('close', done);
    });
    const unpack = spawn('tar', ['-x', '-C', temporary], {
        stdio: ['pipe', 'ignore', 'pipe'],
    });
    let unpackError = '';
    unpack.stderr.on('data', (chunk) => { unpackError += chunk; });
    const unpackDone = new Promise((done, reject) => {
        unpack.on('error', reject);
        unpack.on('close', done);
    });
    archive.stdout.pipe(unpack.stdin);
    const [archiveCode, unpackCode] = await Promise.all([archiveDone, unpackDone]);
    if (archiveCode !== 0 || unpackCode !== 0) {
        await rm(temporary, { recursive: true, force: true });
        const detail = archiveError.trim() || unpackError.trim() || 'archive extraction failed';
        throw new Error(detail);
    }
    try {
        await rename(temporary, destination);
    } catch (error) {
        await rm(temporary, { recursive: true, force: true });
        if (error.code !== 'EEXIST' && error.code !== 'ENOTEMPTY') throw error;
    }
}

async function pathExists(path) {
    try {
        await lstat(path);
        return true;
    } catch (error) {
        if (error.code === 'ENOENT') return false;
        throw error;
    }
}

async function ensureNodeModules(walletDir) {
    const link = join(webDir, 'node_modules');
    if (!(await pathExists(link))) {
        await symlink(join(walletDir, 'node_modules'), link, 'dir');
    }
}

export async function ensureWalletKit() {
    const pin = await readPin();
    const walletDir = resolveWalletDir();
    await verifyWallet(walletDir, pin);
    const kitDir = join(webDir, '.wallet-kit', pin);
    if (!(await pathExists(kitDir))) await extractKit(walletDir, pin, kitDir);
    await requirePath(
        join(kitDir, 'packages/core/src/ui/tokens.css'),
        `wallet kit extraction is incomplete at ${kitDir}`,
    );
    await ensureNodeModules(walletDir);
    return { explorerDir, kitDir, pin, walletDir, webDir };
}

async function main() {
    const kit = await ensureWalletKit();
    process.stdout.write(`${kit.kitDir}\n`);
}

if (import.meta.url === pathToFileURL(process.argv[1] || '').href) {
    main().catch((error) => {
        process.stderr.write(`wallet kit: ${error.message}\n`);
        process.exitCode = 2;
    });
}
