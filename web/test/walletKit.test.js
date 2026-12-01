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
import { mkdirSync, mkdtempSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { expect, it } from 'vitest';
import { ensureWalletKit } from '../tools/walletKit.mjs';

it('returns all five wallet kit values as strings', () => {
    const scratchDir = mkdtempSync(join(tmpdir(), 'xchain-explorer-wallet-kit-result-test-'));
    const explorerRoot = join(scratchDir, 'explorer');
    const walletDir = join(scratchDir, 'wallet');

    try {
        mkdirSync(join(explorerRoot, 'web'), { recursive: true });
        mkdirSync(join(walletDir, 'packages/core/src'), { recursive: true });
        mkdirSync(join(walletDir, 'themes'), { recursive: true });
        mkdirSync(join(walletDir, 'node_modules/react'), { recursive: true });
        writeFileSync(join(walletDir, 'packages/core/src/index.js'), 'export {}\n');
        writeFileSync(join(walletDir, 'themes/default.json'), '{}\n');

        execFileSync('git', ['init', walletDir], { stdio: 'ignore' });
        execFileSync('git', ['-C', walletDir, 'add', 'packages/core/src/index.js', 'themes/default.json']);
        execFileSync('git', [
            '-C', walletDir,
            '-c', 'user.name=test',
            '-c', 'user.email=test@example.com',
            '-c', 'commit.gpgsign=false',
            'commit', '-m', 'fixture',
        ], { stdio: 'ignore' });
        const pin = execFileSync('git', ['-C', walletDir, 'rev-parse', 'HEAD'], {
            encoding: 'utf8',
        }).trim();

        const result = ensureWalletKit({ explorerRoot, walletDir, pin });
        const keys = ['kitDir', 'walletDir', 'pin', 'webDir', 'explorerDir'];

        expect(Object.keys(result).sort()).toEqual(keys.sort());
        for (const key of keys) expect(result[key]).toEqual(expect.any(String));
    } finally {
        rmSync(scratchDir, { force: true, recursive: true });
    }
});
