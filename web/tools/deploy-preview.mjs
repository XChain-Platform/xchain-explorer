// Copyright © 2025-2026 Dankest, LLC
// Based on XChain Platform by Dankest, LLC - https://dankest.llc
//
// SPDX-License-Identifier: AGPL-3.0-or-later
//
// This file is part of XChain Platform. Licensed under the GNU Affero
// General Public License v3.0 or later; see LICENSE.md. A commercial
// license (without AGPL source-disclosure terms) is available -
// contact legal@dankest.llc.

import { execFileSync, spawn } from 'node:child_process';
import { fileURLToPath, pathToFileURL } from 'node:url';

import { previewPlan, runPlan } from './previewPlan.mjs';

const EXPLORER_ROOT = fileURLToPath(new URL('../../', import.meta.url));

function explorerSha() {
    return execFileSync('git', ['rev-parse', 'HEAD'], {
        cwd: EXPLORER_ROOT,
        encoding: 'utf8',
    }).trim();
}

function execute(cmd, args) {
    return new Promise((resolve) => {
        const child = spawn(cmd, args, {
            cwd: EXPLORER_ROOT,
            stdio: 'inherit',
        });
        let settled = false;

        child.once('error', (error) => {
            settled = true;
            process.stderr.write(`${cmd}: ${error.message}\n`);
            resolve(1);
        });
        child.once('close', (code) => {
            if (!settled) resolve(code ?? 1);
        });
    });
}

export async function deployPreview({ dryRun = false } = {}) {
    const host = process.env.XCHAIN_PREVIEW_HOST ?? (dryRun ? 'preview.example' : null);
    if (host === null) throw new Error('XCHAIN_PREVIEW_HOST is required');

    const plan = previewPlan({ sha: explorerSha(), host });
    return runPlan(plan, {
        exec: execute,
        print: (line) => process.stdout.write(`${line}\n`),
        dryRun,
    });
}

async function main() {
    const args = process.argv.slice(2);
    if (args.some((argument) => argument !== '--dry-run') || args.length > 1) {
        process.stderr.write('Usage: node web/tools/deploy-preview.mjs [--dry-run]\n');
        process.exitCode = 2;
        return;
    }

    const result = await deployPreview({ dryRun: args[0] === '--dry-run' });
    if (!result.ok) {
        process.stderr.write(`${result.failed} failed with exit code ${result.code}\n`);
        process.exitCode = result.code || 1;
    }
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
    main().catch((error) => {
        process.stderr.write(`${error.message}\n`);
        process.exitCode = 1;
    });
}
