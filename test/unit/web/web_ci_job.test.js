// Copyright © 2025–2026 Dankest, LLC
// Based on XChain Platform by Dankest, LLC – https://dankest.llc
//
// SPDX-License-Identifier: AGPL-3.0-or-later
//
// This file is part of XChain Platform. Licensed under the GNU Affero
// General Public License v3.0 or later; see LICENSE.md. A commercial
// license (without AGPL source-disclosure terms) is available -
// contact legal@dankest.llc.

'use strict';

const assert = require('node:assert');
const { execFileSync } = require('node:child_process');
const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');
const yaml = require('js-yaml');

const ROOT = path.resolve(__dirname, '..', '..', '..');
const WORKFLOW_PATH = path.join(ROOT, '.github', 'workflows', 'ci.yml');

function jobBody(workflow, name) {
    const lines = workflow.split('\n');
    const start = lines.findIndex((line) => line === `  ${name}:`);
    assert.notStrictEqual(start, -1, `missing ${name} job`);
    const relativeEnd = lines.slice(start + 1).findIndex((line) => /^  [\w-]+:$/.test(line));
    const end = relativeEnd === -1 ? lines.length : start + 1 + relativeEnd;
    return lines.slice(start, end).join('\n');
}

function assertOrdered(source, snippets) {
    let cursor = 0;
    for (const snippet of snippets) {
        const index = source.indexOf(snippet, cursor);
        assert.notStrictEqual(index, -1, `missing or out-of-order workflow text:\n${snippet}`);
        cursor = index + snippet.length;
    }
}

describe('web CI job', function () {
    const workflow = fs.readFileSync(WORKFLOW_PATH, 'utf8');
    const web = jobBody(workflow, 'web');

    it('runs after the reusable CI job on Ubuntu', function () {
        assert.match(web, /^  web:\n    needs: ci\n    runs-on: ubuntu-latest\n    continue-on-error: true\n    steps:/);
    });

    it('prepares the pinned wallet and runs the web suite in order', function () {
        assertOrdered(web, [
            '- uses: actions/checkout@v4\n        with:\n          path: xchain-explorer',
            '- name: Use Node.js 22\n        uses: actions/setup-node@v4\n        with:\n          node-version: "22.23.4"',
            '- name: Read the pinned wallet commit\n        id: wallet-pin\n        working-directory: xchain-explorer\n        run: node -e "require(\'fs\').appendFileSync(process.env.GITHUB_OUTPUT, \'commit=\' + require(\'./web/wallet-pin.json\').commit + \'\\n\')"',
            '- name: Check out the pinned wallet kit\n        uses: actions/checkout@v4\n        with:\n          repository: XChain-Platform/xchain-wallet\n          ref: ${{ steps.wallet-pin.outputs.commit }}\n          path: xchain-wallet',
            '- name: Enable Corepack\n        run: corepack enable',
            '- name: Install wallet dependencies\n        working-directory: xchain-wallet\n        run: pnpm install --frozen-lockfile\n        env:\n          COREPACK_ENABLE_DOWNLOAD_PROMPT: 0',
            '- name: Install the Playwright browser\n        working-directory: xchain-wallet\n        run: pnpm exec playwright install --with-deps chromium',
            '- name: Install explorer dependencies\n        working-directory: xchain-explorer\n        run: npm ci --ignore-scripts',
            '- name: Run explorer web suite\n        working-directory: xchain-explorer\n        run: node web/tools/run.mjs test'
        ]);
    });

    it('executes the parsed wallet pin command and writes the pinned commit', function () {
        const parsed = yaml.load(workflow);
        const walletPinStep = parsed.jobs.web.steps.find((step) => step.id === 'wallet-pin');
        const tempDir = fs.mkdtempSync(path.join(os.tmpdir(), 'xchain-explorer-web-ci-'));
        const outputPath = path.join(tempDir, 'github-output');
        const walletPin = JSON.parse(fs.readFileSync(path.join(ROOT, 'web', 'wallet-pin.json'), 'utf8'));

        try {
            execFileSync('bash', ['-e', '-c', walletPinStep.run], {
                cwd: ROOT,
                env: { ...process.env, GITHUB_OUTPUT: outputPath }
            });
            assert.strictEqual(fs.readFileSync(outputPath, 'utf8'), `commit=${walletPin.commit}\n`);
            assert.match(walletPin.commit, /^[0-9a-f]{40}$/);
        } finally {
            fs.rmSync(tempDir, { recursive: true, force: true });
        }
    });
});
