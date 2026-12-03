// Copyright © 2025–2026 Dankest, LLC
// Based on XChain Platform by Dankest, LLC – https://dankest.llc
//
// SPDX-License-Identifier: AGPL-3.0-or-later
//
// This file is part of XChain Platform. Licensed under the GNU Affero
// General Public License v3.0 or later; see LICENSE.md. A commercial
// license (without AGPL source-disclosure terms) is available -
// contact legal@dankest.llc.

import { execFileSync, spawnSync } from 'node:child_process';
import { lstatSync, mkdirSync, readFileSync, rmSync, statSync, writeFileSync } from 'node:fs';
import { mkdtemp } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { dirname, join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { ensureWalletKit } from '../../tools/walletKit.mjs';

const testDir = dirname(fileURLToPath(import.meta.url));
const toolPath = resolve(testDir, '../../tools/walletKit.mjs');
let scratchDir;
let explorerRoot;
let walletDir;
let pin;

function git(...args) {
    return execFileSync('git', ['-C', walletDir, ...args], { encoding: 'utf8' }).trim();
}

function expectWalletKitError(action, message) {
    expect(action).toThrow(expect.objectContaining({ code: 'WALLET_KIT' }));
    expect(action).toThrow(message);
}

beforeEach(async () => {
    scratchDir = await mkdtemp(join(tmpdir(), 'xchain-explorer-wallet-kit-test-'));
    explorerRoot = join(scratchDir, 'explorer');
    walletDir = join(scratchDir, 'wallet');
    mkdirSync(join(explorerRoot, 'web'), { recursive: true });
    mkdirSync(join(walletDir, 'packages/core/src/ui'), { recursive: true });
    mkdirSync(join(walletDir, 'themes'), { recursive: true });
    writeFileSync(join(walletDir, 'packages/core/src/ui/Button.jsx'), 'export const Button = () => null;\n');
    writeFileSync(join(walletDir, 'themes/midnight.json'), '{"name":"midnight"}\n');

    execFileSync('git', ['init', walletDir], { stdio: 'ignore' });
    git('add', 'packages/core/src/ui/Button.jsx', 'themes/midnight.json');
    git(
        '-c', 'user.name=test',
        '-c', 'user.email=test@example.com',
        '-c', 'commit.gpgsign=false',
        'commit', '-m', 'fixture',
    );
    pin = git('rev-parse', 'HEAD');

    mkdirSync(join(walletDir, 'node_modules/react'), { recursive: true });
    writeFileSync(join(walletDir, 'node_modules/react/package.json'), '{"name":"react"}\n');
});

afterEach(() => {
    rmSync(scratchDir, { force: true, recursive: true });
});

describe('ensureWalletKit', () => {
    it('extracts the pinned files and links wallet dependencies', () => {
        const result = ensureWalletKit({ explorerRoot, walletDir, pin });

        expect(readFileSync(join(result.kitDir, 'packages/core/src/ui/Button.jsx'), 'utf8'))
            .toContain('Button');
        expect(readFileSync(join(result.kitDir, 'themes/midnight.json'), 'utf8'))
            .toContain('midnight');
        expect(lstatSync(join(explorerRoot, 'web/node_modules')).isSymbolicLink()).toBe(true);
        expect(result).toEqual({
            kitDir: join(explorerRoot, 'web/.wallet-kit', pin),
            walletDir,
            pin,
            webDir: join(explorerRoot, 'web'),
            explorerDir: explorerRoot,
        });
    });

    it('reuses an existing extraction without changing its files', () => {
        const first = ensureWalletKit({ explorerRoot, walletDir, pin });
        const extractedFile = join(first.kitDir, 'packages/core/src/ui/Button.jsx');
        const originalMtime = statSync(extractedFile).mtimeMs;

        const second = ensureWalletKit({ explorerRoot, walletDir, pin });

        expect(second.kitDir).toBe(first.kitDir);
        expect(statSync(extractedFile).mtimeMs).toBe(originalMtime);
    });

    it('does not write inside the wallet checkout', () => {
        ensureWalletKit({ explorerRoot, walletDir, pin });

        expect(git('status', '--porcelain')).toBe('?? node_modules/');
    });

    it('rejects a missing wallet directory', () => {
        const missing = join(scratchDir, 'missing-wallet');
        const action = () => ensureWalletKit({ explorerRoot, walletDir: missing, pin });

        expectWalletKitError(action, /wallet directory is missing/);
    });

    it('rejects a short pin', () => {
        const action = () => ensureWalletKit({ explorerRoot, walletDir, pin: 'abc123' });

        expectWalletKitError(action, /40-character hex commit/);
    });

    it('rejects a commit absent from the wallet', () => {
        const unknownPin = '0'.repeat(40);
        const action = () => ensureWalletKit({ explorerRoot, walletDir, pin: unknownPin });

        expectWalletKitError(action, /wallet commit .* is missing/);
    });

    it('rejects a wallet without React dependencies', () => {
        rmSync(join(walletDir, 'node_modules/react'), { force: true, recursive: true });
        const action = () => ensureWalletKit({ explorerRoot, walletDir, pin });

        expectWalletKitError(action, /wallet React dependency is missing/);
    });

    it('exits 2 when the script cannot find the configured wallet', () => {
        const missing = join(scratchDir, 'script-missing-wallet');
        const result = spawnSync(process.execPath, [toolPath], {
            encoding: 'utf8',
            env: { ...process.env, XCHAIN_WALLET_DIR: missing },
        });

        expect(result.status).toBe(2);
        expect(result.stderr).toContain('wallet directory is missing');
    });
});
