// @vitest-environment node
// Copyright (c) 2025-2026 Dankest, LLC
// SPDX-License-Identifier: AGPL-3.0-or-later

// Reads the drawn look of every link of the production build, without the network.
import { execFile } from 'node:child_process';
import { readFileSync, readdirSync } from 'node:fs';
import { mkdtemp, rm } from 'node:fs/promises';
import { createRequire } from 'node:module';
import { tmpdir } from 'node:os';
import { join, resolve } from 'node:path';
import { promisify } from 'node:util';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { copyThemeFiles } from '../../vite.config.mjs';
import { serveBuild } from '../browser/serveBuild.js';
import { readLinks } from './readLinks.js';

const explorerDir = process.cwd();
const walletDir = process.env.XCHAIN_WALLET_DIR
    ? resolve(explorerDir, process.env.XCHAIN_WALLET_DIR)
    : resolve(explorerDir, '../xchain-wallet');
const require = createRequire(import.meta.url);
const fixtureDir = resolve(explorerDir, 'web/test/fixtures/testnet');
const recorded = new Map(readdirSync(fixtureDir)
    .filter((name) => name !== 'manifest.json')
    .map((name) => JSON.parse(readFileSync(join(fixtureDir, name), 'utf8')))
    .map(({ url, body }) => [url, body]));

const ADDRESS = 'tb1ql64k3uy9zgamkck5v6zwf7zantafzggse38nnl';
const HASH = '988a16dfdd6be0fa4ab2d3d186df8aba0ff6d7900ceff58e311e11de3cb099a9';
const ROW = {
    action: 'SEND', action_format: 0, action_index: '567', block_index: '163738', timestamp: '1795000000',
    source: ADDRESS, destination: ADDRESS, address: ADDRESS, owner: ADDRESS, caller: ADDRESS,
    tick: 'XCHAIN', give_tick: 'XCHAIN', get_tick: 'VELVETDUCK', give_coin: 'TBTC', get_coin: 'TBTC',
    amount: '5', give_amount: '5', get_amount: '5', contract_index: '563', status: 'valid', tx_hash: HASH,
};

const HOME = {
    network: recorded.get('/TBTC/api/network'),
    actions: { data: [ROW], total: 1 },
    actionsTotal: 1,
    history: { data: [{ ...ROW, details: ROW }], total: 1 },
    blocks: { data: [{ block_index: '163738', timestamp: '1795000000', actions: {} }], total: 1 },
};

function answer(url) {
    if (url.pathname.endsWith('/api/home')) return HOME;
    if (url.pathname.endsWith('/api/sends/XCHAIN/token')) {
        return { total: 2, data: [ROW, { ...ROW, action_index: '568', legs_total: 3 }] };
    }
    const body = recorded.get(url.pathname + url.search) ?? recorded.get(url.pathname);
    if (body) return body;
    if (/\/api\/action\//.test(url.pathname)) return ROW;
    return { total: 1, data: [ROW] };
}

const PAGES = [
    ['/about', 15], ['/privacy', 5], ['/terms', 5], ['/404', 3], ['/styleguide', 20],
    ['/testnet', 4], ['/testnet/search/XCHAIN', 2],
    ['/TBTC/actions', 2], ['/TBTC/sends', 4], ['/TBTC/orders', 2], ['/TBTC/executions', 2],
    ['/TBTC/action/567', 3], ['/TBTC/token/XCHAIN', 1], [`/TBTC/address/${ADDRESS}`, 1],
    [`/TBTC/tx/${HASH}`, 2],
];
const VIEWS = [[1440, 'dark'], [1440, 'light'], [390, 'light'], [390, 'dark']];
const FOOTER_LINKS = 19;
const THEMES = ['xchain', 'midnight', 'paper', 'high-contrast'];

let outDir;
let server;
let browser;

beforeAll(async () => {
    outDir = await mkdtemp(join(tmpdir(), 'explorer-links-'));
    await promisify(execFile)(process.execPath, ['web/tools/run.mjs', 'build', '--outDir', outDir], {
        cwd: explorerDir,
        env: { ...process.env, NODE_ENV: 'production' },
        maxBuffer: 16 * 1024 * 1024,
    });
    copyThemeFiles({ outDir: join(outDir, 'themes') });
    server = await serveBuild(outDir, answer);
    const { chromium } = require(process.env.PLAYWRIGHT_PATH || join(walletDir, 'node_modules/playwright'));
    browser = await chromium.launch({ headless: true });
}, 300_000);

afterAll(async () => {
    await browser?.close();
    await server?.close();
    if (outDir) await rm(outDir, { recursive: true, force: true });
});

async function open(path, theme) {
    const context = await browser.newContext({ viewport: { width: 1440, height: 900 }, serviceWorkers: 'block' });
    if (theme) await context.addInitScript((id) => localStorage.setItem('xchain-explorer.theme', id), theme);
    await context.route((url) => url.origin !== server.origin, (route) => route.abort());
    const page = await context.newPage();
    await page.goto(server.origin + path);
    return { context, page };
}

const shownLinks = ({ links }, ...kinds) => links.filter(({ kind, hasText }) => hasText && kinds.includes(kind));
const textLinks = (read) => shownLinks(read, 'text', 'tile');

// The example frames of the style guide load their styles on their own.
const framesStyled = () => [...document.querySelectorAll('iframe')].every(({ contentDocument }) => {
    const sheets = [...contentDocument.querySelectorAll('link[rel="stylesheet"]')];
    return sheets.length > 0 && sheets.every(({ sheet }) => sheet);
});

async function expectOneLook(page, path, least) {
    const ready = async () => {
        const read = await page.evaluate(readLinks);
        return [textLinks(read).length >= least, shownLinks(read, 'footer').length >= FOOTER_LINKS];
    };
    await expect.poll(ready, { timeout: 20_000 }).toEqual([true, true]);
    await page.waitForTimeout(300);
    for (const [width, colorScheme] of VIEWS) {
        await page.setViewportSize({ width, height: 900 });
        await page.emulateMedia({ colorScheme });
        await page.waitForTimeout(100);
        await page.waitForFunction(framesStyled);
        const read = await page.evaluate(readLinks);
        const wrong = read.links.filter(({ faults, contrast }) => faults.length > 0 || (contrast !== null && contrast < 4.5));
        expect(wrong, `${path} at ${width} in ${colorScheme}`).toEqual([]);
    }
}

describe('every text link of the built pages', () => {
    it.each(PAGES)('has the one look on %s', async (path, least) => {
        const { context, page } = await open(path);
        await expectOneLook(page, path, least);
        await context.close();
    }, 60_000);

    it.each([
        ['midnight', '#432D7A', '#C4B5FD'],
        ['paper', '#6A340E', '#F0B878'],
        ['high-contrast', '#0B304A', '#BFDBFE'],
    ])('keeps the look and its contrast in the theme %s', async (theme, light, dark) => {
        for (const [path, least] of [['/testnet', 4], ['/TBTC/sends', 4], ['/terms', 5]]) {
            const { context, page } = await open(path, theme);
            await expectOneLook(page, path, least);
            for (const [colorScheme, blue] of [['light', light], ['dark', dark]]) {
                await page.emulateMedia({ colorScheme });
                await expect.poll(() => page.evaluate(() => (
                    getComputedStyle(document.documentElement).getPropertyValue('--xc-link').trim()
                ))).toBe(blue);
            }
            await context.close();
        }
    }, 60_000);

    it.each(THEMES)('leaves the footer without blue and underline in the theme %s', async (theme) => {
        const { context, page } = await open('/terms', theme);
        const footer = page.locator('#root > div > footer');
        for (const colorScheme of ['light', 'dark']) {
            await page.emulateMedia({ colorScheme });
            await page.waitForFunction((mode) => document.documentElement.dataset.xcTheme === mode, colorScheme);
            const read = await footer.evaluate((element) => {
                const colorOf = (name) => {
                    const probe = document.createElement('i');
                    probe.style.color = `var(${name})`;
                    element.append(probe);
                    const { color } = getComputedStyle(probe);
                    probe.remove();
                    return color;
                };
                const ink = colorOf('--xc-text');
                const links = [...element.querySelectorAll('a[href]')];
                const words = (link) => link.textContent.trim() !== '';
                const color = (link) => getComputedStyle(link).color;
                const line = (link) => getComputedStyle(link).textDecorationLine;
                return {
                    muted: links.filter((link) => words(link) && color(link) === colorOf('--xc-text-muted') && line(link) === 'none').length,
                    round: links.filter((link) => !words(link) && color(link) === ink).length,
                    owner: getComputedStyle(links.at(-1).querySelector('strong')).color === ink,
                };
            });
            expect(read).toEqual({ muted: FOOTER_LINKS, round: 3, owner: true });
        }
        const last = footer.locator('a[href]').last();
        await last.hover();
        expect(await last.evaluate((link) => {
            const { textDecorationLine, textUnderlineOffset, fontSize } = getComputedStyle(link);
            return [textDecorationLine, parseFloat(textUnderlineOffset) / parseFloat(fontSize)];
        })).toEqual(['underline', expect.closeTo(0.15, 3)]);
        await context.close();
    }, 60_000);

    it.each([
        ['/TBTC/token/XCHAIN?tab=sends', '3 recipients', 1],
        ['/TBTC/governance', 'Bitcoin', 3],
    ])('draws a bubble that is a link on %s like any other bubble', async (path, text, count) => {
        const { context, page } = await open(path);
        const bubbles = async () => shownLinks(await page.evaluate(readLinks), 'bubble');
        await expect.poll(async () => (await bubbles()).length, { timeout: 20_000 }).toBe(count);
        const read = await bubbles();
        expect(read.some((bubble) => bubble.text.includes(text))).toBe(true);
        expect(read.flatMap(({ faults }) => faults)).toEqual([]);
        await context.close();
    }, 60_000);

    it('shows the actions on the home page as bubbles without a link', async () => {
        const { context, page } = await open('/testnet');
        const rows = page.getByRole('list', { name: 'Latest Actions' }).getByRole('listitem');
        await rows.first().waitFor();
        const names = rows.locator('> [data-bubble]');
        expect(await names.count()).toBe(await rows.count());
        expect(await names.first().textContent()).toBe('SEND');
        expect(await rows.locator('a [data-bubble], [data-bubble] a').count()).toBe(0);
        await context.close();
    }, 60_000);

    it('leaves the headings of the API reference alone', async () => {
        const { context, page } = await open('/api');
        await page.locator('.swagger-ui a.nostyle').first().waitFor();
        const { links } = await page.evaluate(readLinks);
        expect(links.filter(({ faults }) => faults.length > 0)).toEqual([]);
        expect(links.filter(({ kind }) => kind === 'reference heading').length).toBeGreaterThan(20);
        await context.close();
    }, 60_000);

    it('thickens its line under the pointer and the keyboard, and moves nothing', async () => {
        const { context, page } = await open('/TBTC/action/567');
        const link = page.locator('a[href^="/TBTC/address/"]').first();
        const text = link.locator('[dir="ltr"]');
        const line = () => text.evaluate((element) => getComputedStyle(element).textDecorationThickness);
        await link.waitFor();
        const box = await link.boundingBox();
        expect(await line()).toBe('1px');
        await link.hover();
        expect(await line()).toBe('2px');
        expect(await link.boundingBox()).toEqual(box);
        await page.mouse.move(0, 0);
        expect(await line()).toBe('1px');
        for (let step = 0; step < 80 && await line() === '1px'; step += 1) await page.keyboard.press('Tab');
        expect(await line()).toBe('2px');
        await context.close();
    }, 60_000);

    it('reads a link with its own look as wrong', async () => {
        const { context, page } = await open('/terms');
        await page.locator('#root a[href^="#"]').first().waitFor();
        await page.addStyleTag({ content: '#root li a { color: red; text-decoration: none; }' });
        const wrong = textLinks(await page.evaluate(readLinks)).filter(({ faults }) => faults.length > 0);
        expect(wrong.length).toBeGreaterThan(0);
        await context.close();
    }, 60_000);

    it('reads a bubble with the look of a text link, and plain text marked as a bubble, as wrong', async () => {
        const { context, page } = await open('/TBTC/token/XCHAIN?tab=sends');
        await page.locator('a [data-bubble]').first().waitFor();
        const faults = async () => (await page.evaluate(readLinks)).links.flatMap((link) => link.faults);
        expect(await faults()).toEqual([]);
        await page.addStyleTag({ content: 'a [data-bubble] { color: var(--xc-link); text-decoration: underline; }' });
        expect(await faults()).toEqual(['looks like a text link: blue', 'looks like a text link: underline']);
        await page.addStyleTag({ content: 'a [data-bubble] { all: unset !important; }' });
        expect(await faults()).toContain('a bubble without a box');
        await context.close();
    }, 60_000);
});
