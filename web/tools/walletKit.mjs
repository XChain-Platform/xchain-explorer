// Copyright © 2025–2026 Dankest, LLC
// Based on XChain Platform by Dankest, LLC – https://dankest.llc
//
// SPDX-License-Identifier: AGPL-3.0-or-later
//
// This file is part of XChain Platform. Licensed under the GNU Affero
// General Public License v3.0 or later; see LICENSE.md. A commercial
// license (without AGPL source-disclosure terms) is available -
// contact legal@dankest.llc.

import { execFileSync } from 'node:child_process';
import {
    existsSync,
    lstatSync,
    mkdirSync,
    mkdtempSync,
    readFileSync,
    renameSync,
    rmSync,
    statSync,
    symlinkSync,
} from 'node:fs';
import { tmpdir } from 'node:os';
import { dirname, isAbsolute, join, resolve } from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';

const defaultExplorerRoot = resolve(dirname(fileURLToPath(import.meta.url)), '../..');

function walletKitError(reason, cause) {
    const error = new Error(reason, cause ? { cause } : undefined);
    error.code = 'WALLET_KIT';
    return error;
}

function defaultPin(explorerRoot) {
    const pinPath = join(explorerRoot, 'web/wallet-pin.json');
    try {
        return JSON.parse(readFileSync(pinPath, 'utf8')).commit;
    } catch (error) {
        throw walletKitError(`cannot read wallet pin from ${pinPath}`, error);
    }
}

function resolveWalletDir(explorerRoot, walletDir) {
    const configured = walletDir ?? process.env.XCHAIN_WALLET_DIR ?? '../xchain-wallet';
    return isAbsolute(configured) ? configured : resolve(explorerRoot, configured);
}

function requireDirectory(path, reason) {
    try {
        if (statSync(path).isDirectory()) return;
    } catch {
        throw walletKitError(reason);
    }
    throw walletKitError(reason);
}

function verifyCommit(walletDir, pin) {
    try {
        execFileSync('git', ['-C', walletDir, 'cat-file', '-e', `${pin}^{commit}`], {
            stdio: 'ignore',
        });
    } catch (error) {
        throw walletKitError(`wallet commit ${pin} is missing from ${walletDir}`, error);
    }
}

function pathExists(path) {
    try {
        lstatSync(path);
        return true;
    } catch (error) {
        if (error.code === 'ENOENT') return false;
        throw error;
    }
}

function extractKit(walletDir, pin, kitDir) {
    const archiveRoot = mkdtempSync(join(tmpdir(), 'xchain-wallet-kit-'));
    const archivePath = join(archiveRoot, 'wallet-kit.tar');
    const partialDir = `${kitDir}.partial`;

    mkdirSync(dirname(kitDir), { recursive: true });
    rmSync(partialDir, { force: true, recursive: true });
    mkdirSync(partialDir);

    try {
        execFileSync(
            'git',
            ['-C', walletDir, 'archive', '-o', archivePath, pin, 'packages/core/src', 'themes'],
            { stdio: 'ignore' },
        );
        execFileSync('tar', ['-xf', archivePath, '-C', partialDir], { stdio: 'ignore' });
        renameSync(partialDir, kitDir);
    } catch (error) {
        rmSync(partialDir, { force: true, recursive: true });
        throw walletKitError(`could not extract wallet kit for ${pin}: ${error.message}`, error);
    } finally {
        rmSync(archiveRoot, { force: true, recursive: true });
    }
}

export function ensureWalletKit({ explorerRoot, walletDir, pin } = {}) {
    const resolvedExplorerRoot = resolve(explorerRoot ?? defaultExplorerRoot);
    const resolvedWalletDir = resolveWalletDir(resolvedExplorerRoot, walletDir);
    const resolvedPin = pin ?? defaultPin(resolvedExplorerRoot);

    requireDirectory(resolvedWalletDir, `wallet directory is missing at ${resolvedWalletDir}`);
    if (!/^[0-9a-f]{40}$/i.test(resolvedPin)) {
        throw walletKitError(`wallet pin must be a 40-character hex commit: ${resolvedPin}`);
    }
    verifyCommit(resolvedWalletDir, resolvedPin);
    requireDirectory(
        join(resolvedWalletDir, 'node_modules/react'),
        `wallet React dependency is missing at ${join(resolvedWalletDir, 'node_modules/react')}`,
    );

    const webDir = join(resolvedExplorerRoot, 'web');
    const kitDir = join(webDir, '.wallet-kit', resolvedPin);
    if (!existsSync(kitDir)) extractKit(resolvedWalletDir, resolvedPin, kitDir);

    const nodeModules = join(webDir, 'node_modules');
    if (!pathExists(nodeModules)) {
        try {
            symlinkSync(join(resolvedWalletDir, 'node_modules'), nodeModules, 'dir');
        } catch (error) {
            throw walletKitError(`could not link wallet dependencies at ${nodeModules}`, error);
        }
    }

    return {
        kitDir,
        walletDir: resolvedWalletDir,
        pin: resolvedPin,
        webDir,
        explorerDir: resolvedExplorerRoot,
    };
}

if (import.meta.url === pathToFileURL(process.argv[1] || '').href) {
    try {
        process.stdout.write(`${ensureWalletKit().kitDir}\n`);
    } catch (error) {
        process.stderr.write(`${error.message}\n`);
        process.exitCode = error.code === 'WALLET_KIT' ? 2 : 1;
    }
}
