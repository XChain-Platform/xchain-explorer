// @vitest-environment node
// Copyright (c) 2025-2026 Dankest, LLC
// SPDX-License-Identifier: AGPL-3.0-or-later

import { readFileSync } from 'node:fs';
import { createRequire } from 'node:module';
import { join, resolve } from 'node:path';
import { pathToFileURL } from 'node:url';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';

const webDir = resolve(process.cwd(), 'web');
const walletDir = process.env.XCHAIN_WALLET_DIR
    ? resolve(process.cwd(), process.env.XCHAIN_WALLET_DIR)
    : resolve(process.cwd(), '../xchain-wallet');
const require = createRequire(import.meta.url);
// The live mempool row is 37px high: one text line.
const ONE_LINE_ROW = 38;
let server;
let browser;
let url;

beforeAll(async () => {
    const load = (path) => import(/* @vite-ignore */ pathToFileURL(join(walletDir, 'node_modules', path)).href);
    const { createServer } = await load('vite/dist/node/index.js');
    const react = (await load('@vitejs/plugin-react/dist/index.js')).default;
    const pin = JSON.parse(readFileSync(join(webDir, 'wallet-pin.json'), 'utf8')).commit;
    const core = join(webDir, '.wallet-kit', pin, 'packages/core/src');
    server = await createServer({
        configFile: false,
        root: webDir,
        logLevel: 'silent',
        plugins: [react()],
        resolve: {
            alias: {
                '@xchain-wallet/core': core,
                '#theme-format': join(core, 'theme/format/validateTheme.js'),
            },
            dedupe: ['react', 'react-dom'],
        },
        define: { __XCHAIN_RELEASE__: '{}' },
        server: { host: '127.0.0.1', fs: { allow: [resolve(webDir, '..'), walletDir] } },
        cacheDir: '.vite/mempool-rows',
    });
    await server.listen();
    url = `${server.resolvedUrls.local[0]}test/style/fixtures/mempool-rows.html`;
    const { chromium } = require(process.env.PLAYWRIGHT_PATH || join(walletDir, 'node_modules/playwright'));
    browser = await chromium.launch({ headless: true });
}, 60_000);

afterAll(async () => {
    await browser?.close();
    await server?.close();
});

async function rowHeights(page) {
    return page.evaluate(() => [...document.querySelectorAll('table tbody tr')]
        .map((row) => row.getBoundingClientRect().height));
}

describe('mempool rows in a real browser', () => {
    it.each([390, 1280, 1440, 1920])('keeps every row one line high at %ipx', async (width) => {
        const page = await browser.newPage({ viewport: { width, height: 900 } });
        try {
            await page.goto(url);
            await page.waitForFunction(() => document.querySelectorAll('table tbody tr').length === 6);
            const heights = await rowHeights(page);
            expect(Math.max(...heights)).toBeLessThanOrEqual(ONE_LINE_ROW);

            // Control: letting the summary wrap must be caught by the same measure.
            await page.addStyleTag({
                content: '[class*="listLine"], [class*="listLine"] * '
                    + '{ white-space: normal !important; overflow-wrap: anywhere !important; }',
            });
            expect(Math.max(...await rowHeights(page))).toBeGreaterThan(ONE_LINE_ROW);
        } finally {
            await page.close();
        }
    }, 60_000);
});
