// @vitest-environment node
// Copyright (c) 2025-2026 Dankest, LLC
// SPDX-License-Identifier: AGPL-3.0-or-later

// Pages a many-address list in the production build (dev React hides the render loop).
import { execFile } from 'node:child_process';
import { mkdtemp, rm } from 'node:fs/promises';
import { createRequire } from 'node:module';
import { tmpdir } from 'node:os';
import { join, resolve } from 'node:path';
import { promisify } from 'node:util';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { serveBuild } from './serveBuild.js';

const explorerDir = process.cwd();
const walletDir = process.env.XCHAIN_WALLET_DIR
    ? resolve(explorerDir, process.env.XCHAIN_WALLET_DIR)
    : resolve(explorerDir, '../xchain-wallet');
const require = createRequire(import.meta.url);
const ADDRESS = 'DAirdrop9CmEXL2YVb8sMxGztswhi51G3h';
const TOTAL = 35;
const PAGE = 10;
const BASE58 = '123456789ABCDEFGHJKLMNPQRSTUVWXYZabcdefghijkmnopqrstuvwxyz';

const recipient = (n) => `D${Array.from({ length: 33 }, (_, i) => BASE58[(n * 7 + i * 11 + 3) % 58]).join('')}`;
const SENDS = Array.from({ length: TOTAL }, (_, n) => ({
    action: 'SEND',
    action_format: 1,
    action_index: String(53613 - n),
    block_index: '6515218',
    timestamp: '1798331621',
    source: ADDRESS,
    destination: recipient(n),
    tick: 'XCHAIN',
    amount: n % 3 ? '586.07974152' : '591.26612021',
    status: 'valid',
    tx_hash: '4e'.repeat(32),
    tx_index: '53611',
}));

// A waiting send adds a row to page 1; without it the old loop did not start.
const WAITING = {
    action: 'SEND',
    source: ADDRESS,
    tx_hash: 'ab'.repeat(32),
    first_seen: 1798331600,
    recipient_count: 170,
    recipient_total: '48213.10301024',
    recipient_tick: 'XCHAIN',
    pending_counts: { credits: 170 },
    pending: { credits: [] },
};

function answer(url) {
    if (url.pathname.startsWith('/DOGE/api/pending/')) return { total: 1, data: [WAITING] };
    if (!url.pathname.startsWith('/DOGE/api/sends/')) return { total: 0, data: [] };
    const limit = Number(url.searchParams.get('limit') ?? PAGE);
    const page = Number(url.searchParams.get('page') ?? 1);
    return { total: TOTAL, data: SENDS.slice((page - 1) * limit, page * limit) };
}

let outDir;
let server;
let browser;

beforeAll(async () => {
    outDir = await mkdtemp(join(tmpdir(), 'explorer-paging-'));
    await promisify(execFile)(process.execPath, ['web/tools/run.mjs', 'build', '--outDir', outDir], {
        cwd: explorerDir,
        env: { ...process.env, NODE_ENV: 'production' },
        maxBuffer: 16 * 1024 * 1024,
    });
    server = await serveBuild(outDir, answer);
    const { chromium } = require(process.env.PLAYWRIGHT_PATH || join(walletDir, 'node_modules/playwright'));
    browser = await chromium.launch({ headless: true });
}, 300_000);

afterAll(async () => {
    await browser?.close();
    await server?.close();
    if (outDir) await rm(outDir, { recursive: true, force: true });
});

async function openSends(width) {
    const context = await browser.newContext({ viewport: { width, height: 900 }, serviceWorkers: 'block' });
    await context.route((url) => url.origin !== server.origin, (route) => route.abort());
    const page = await context.newPage();
    const errors = [];
    page.on('pageerror', (error) => errors.push(error.message));
    page.on('console', (message) => {
        if (message.type() === 'error' && message.text().includes('React error')) errors.push(message.text());
    });
    await page.goto(`${server.origin}/DOGE/address/${ADDRESS}?tab=sends`);
    await page.locator('tbody tr').first().waitFor();
    return { context, page, errors };
}

async function expectPage(page, errors, first) {
    const shown = Math.min(PAGE, TOTAL - first) + (first === 0 ? 1 : 0);
    const rows = page.locator('tbody tr');
    const wanted = page.locator(`tbody tr [title="${SENDS[first].destination}"]`);
    await wanted.first().waitFor({ state: 'attached', timeout: 10_000 }).catch(() => {});
    await page.waitForTimeout(500);
    expect(errors).toEqual([]);
    expect(await page.getByText('Could not load this page').count()).toBe(0);
    expect(await rows.count()).toBe(shown);
    expect(await wanted.count()).toBeGreaterThan(0);
}

describe.each([1440, 390])('a list of many addresses at %i px in a production build', (width) => {
    it.each([['Next', PAGE], ['Last', PAGE * 3]])('survives a click on %s', async (name, first) => {
        const { context, page, errors } = await openSends(width);
        await expectPage(page, errors, 0);
        await page.getByRole('button', { name }).first().click();
        await expectPage(page, errors, first);
        await context.close();
    }, 60_000);
});
