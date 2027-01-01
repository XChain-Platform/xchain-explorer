/*********************************************************************
 *
 * Copyright © 2025-2026 Dankest, LLC
 * Based on XChain Platform by Dankest, LLC - https://dankest.llc
 *
 * SPDX-License-Identifier: AGPL-3.0-or-later
 *
 * This file is part of XChain Platform. Licensed under the GNU Affero
 * General Public License v3.0 or later; see LICENSE.md. A commercial
 * license (without AGPL source-disclosure terms) is available -
 * contact legal@dankest.llc.
 *
 ********************************************************************/

import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import { test, expect } from '@playwright/test';
import {
    consoleProblems,
    layoutProblems,
    sheetProblems,
} from './pageHealth.mjs';
import { pageWaitMs, rateBudgetFailure, retryAfterMs } from './rateLimit.mjs';
import { classifyRequest } from './requestMatch.mjs';
import { normalizeColor } from './acceptanceChecks.mjs';
import {
    PHONE_MENU_ROWS,
    START_HERE_TILES,
    TASK_MENU_TRIGGERS,
    TOKEN_TAB_ITEMS,
} from './menuExpectations.mjs';
import {
    moreSheetGroups,
    moreSheetProblems,
    sheetLabel,
} from './moreSheetExpectations.mjs';

const ADDRESS = 'tb1ql64k3uy9zgamkck5v6zwf7zantafzggse38nnl';
const TRANSACTION = '988a16dfdd6be0fa4ab2d3d186df8aba0ff6d7900ceff58e311e11de3cb099a9';
const COINS = new Set(['BTC', 'DOGE', 'LTC', 'TBTC', 'TDOGE', 'TLTC', 'RBTC', 'RDOGE', 'RLTC']);
export const READY_TIMEOUT_MS = 90000;
const endpoints = JSON.parse(await readFile(
    new URL('../../src/api/endpoints.json', import.meta.url),
    'utf8',
));
const pageInventory = JSON.parse(await readFile(
    new URL('../../src/legacy/pageInventory.json', import.meta.url),
    'utf8',
));
const GAP_PATHS = [
    ...pageInventory
        .filter(({ status }) => status === 'new')
        .map(({ path }) => path
            .replaceAll('{COIN}', 'TBTC')
            .replace(/\{[^}]+\}/g, ':parameter'))
        .filter((path) => !path.includes(':')),
    '/TBTC/block/163708',
    '/TBTC/dispenser/39',
    '/TBTC/market/XCHAIN/BTC',
    '/TBTC/contract/563',
    '/TBTC/checkpoint/164616',
    '/TBTC/execution/1',
    '/TBTC/action/567',
    '/TBTC/token/XCHAIN',
    `/TBTC/address/${ADDRESS}`,
    `/TBTC/tx/${TRANSACTION}`,
];
const { exceptions: endpointExceptions, ...templates } = endpoints;
const requestRules = {
    templates,
    exceptions: [...Object.values(endpointExceptions), '/icon/default.png'],
    isCoin: (value) => COINS.has(value),
};
const rateGate = { resetUntil: 0, retryUntil: 0 };

const ROUTES = [
    {
        name: 'Testnet home', path: '/testnet', ready: 'XChain Testnet Explorer',
        mainSearch: false,
        labelRules: [
            {
                selector: 'section[aria-label="Network statistics"] > section > div:first-child',
                // The first card is named for the price it could read
                labels: [/^XCHAIN (fee )?price$/, 'Actions', 'Tokens', 'Latest blocks', 'Fees'],
                exact: true,
            },
            {
                selector: 'section[aria-label="Latest network activity"] h2',
                labels: ['Latest Blocks', 'Latest Actions'],
                exact: true,
            },
        ],
    },
    {
        name: 'search XCHAIN', path: '/testnet/search/XCHAIN', ready: 'Results for',
        labelRules: [{
            selector: 'section[aria-label="Best match"] h2',
            labels: ['XCHAIN'],
        }],
    },
    {
        name: 'VELVETDUCK token', path: '/TDOGE/token/VELVETDUCK', ready: 'VELVETDUCK',
        interactive: true, mobileSheets: true,
        labelRules: [{
            selector: 'dt', exact: true,
            labels: ['Blockchain', 'Current supply', 'Max supply', 'Owner', 'Market cap', 'Price', 'Floor', '24h volume'],
        }],
    },
    {
        name: 'XCHAIN token', path: '/TBTC/token/XCHAIN', ready: 'XCHAIN',
        labelRules: [{
            selector: 'dt', exact: true,
            labels: ['Blockchain', 'Current supply', 'Max supply', 'Owner', 'Market cap', 'Price', 'Floor', '24h volume', 'Fee price'],
        }],
    },
    {
        name: 'TBTC address', path: `/TBTC/address/${ADDRESS}`, ready: ADDRESS,
        labelRules: [{
            selector: 'dt', exact: true,
            labels: ['Blockchain', 'Confirmed balance', 'Pending', 'Estimated value', 'Total received', 'Confirmed UTXOs', 'Address type', 'Last activity'],
        }],
    },
    {
        name: 'TBTC transaction', path: `/TBTC/tx/${TRANSACTION}`, ready: 'Transaction',
        labelRules: [
            {
                selector: '[role="tab"]', exact: true,
                labels: ['Actions', 'Technical data'],
            },
            {
                selector: 'dt',
                labels: ['Blockchain', 'Status', 'Block', 'Time', 'Source', 'Actions', 'Protocol fee', 'Network fee'],
            },
        ],
    },
];

assert.deepStrictEqual(
    ROUTES.find(({ name }) => name === 'TBTC transaction')?.labelRules,
    [
        {
            selector: '[role="tab"]', exact: true,
            labels: ['Actions', 'Technical data'],
        },
        {
            selector: 'dt',
            labels: ['Blockchain', 'Status', 'Block', 'Time', 'Source', 'Actions', 'Protocol fee', 'Network fee'],
        },
    ],
);

function requestKey(request) {
    return JSON.stringify([request.method(), request.url(), request.postData()]);
}

export function shouldCountFailedRequest(request, page) {
    const pageOrigin = new URL(page.url()).origin;
    return request.frame() === page.mainFrame()
        && new URL(request.url()).origin === pageOrigin;
}

export function shouldCountConsoleMessage(url, page) {
    if (url === '') return true;
    try {
        return new URL(url).origin === new URL(page.url()).origin;
    } catch {
        return false;
    }
}

function beginHealth(page) {
    const state = { attempts: [], byRequest: new WeakMap(), messages: [], responses: [], requests: [] };
    page.on('request', (request) => {
        const attempt = { key: requestKey(request), url: request.url(), startedAt: Date.now() };
        state.attempts.push(attempt);
        state.byRequest.set(request, attempt);
        state.requests.push(request.url());
    });
    page.on('requestfailed', (request) => {
        const attempt = state.byRequest.get(request);
        if (!shouldCountFailedRequest(request, page)) {
            if (attempt) attempt.ignored = true;
            return;
        }
        if (attempt) attempt.status = 0;
        state.responses.push({ url: request.url(), status: 0 });
    });
    page.on('response', (response) => recordResponse(state, response));
    page.on('console', (message) => {
        const location = message.location();
        if (!shouldCountConsoleMessage(location.url, page)) return;
        const text = message.text();
        state.messages.push({
            type: message.type(),
            text,
            url: text.includes('status of 429')
                ? state.last429Url || location.url
                : location.url,
        });
    });
    return state;
}

function recordResponse(state, response) {
    const status = response.status();
    const attempt = state.byRequest.get(response.request());
    const headers = response.headers();
    if (attempt) {
        attempt.status = status;
        attempt.responseAt = Date.now();
        attempt.retryAfter = retryAfterMs(headers, attempt.responseAt);
    }
    state.responses.push({ url: response.url(), status });
    const wait = pageWaitMs(headers);
    if (wait > 0) rateGate.resetUntil = Math.max(rateGate.resetUntil, Date.now() + wait);
    if (status === 429) {
        const retry = retryAfterMs(headers);
        if (retry !== null) rateGate.retryUntil = Math.max(rateGate.retryUntil, Date.now() + retry);
        state.last429Url = response.url();
    }
}

function retryFor(attempts, index) {
    const failed = attempts[index];
    if (failed.retryAfter === null || !Number.isFinite(failed.responseAt)) return null;
    const earliest = failed.responseAt + failed.retryAfter;
    return attempts.slice(index + 1).find((attempt) => (
        attempt.key === failed.key
        && attempt.startedAt >= earliest
        && attempt.status >= 200
        && attempt.status <= 399
    ));
}

function strictRequestProblems(attempts) {
    return attempts.flatMap((attempt, index) => {
        if (attempt.ignored) return [];
        if (attempt.status === 429 && retryFor(attempts, index)) return [];
        if (!(typeof attempt.status === 'number' && attempt.status >= 100)) {
            return [`failed ${attempt.url}`];
        }
        if (attempt.status >= 400) return [`${attempt.status} ${attempt.url}`];
        return [];
    });
}

async function waitForRateGate(page) {
    const wait = Math.max(rateGate.resetUntil, rateGate.retryUntil) - Date.now();
    if (wait > 0) {
        const testInfo = test.info();
        testInfo.setTimeout(rateGateTimeout(testInfo.timeout, wait));
        await page.waitForTimeout(wait);
    }
}

export function rateGateTimeout(currentTimeout, waitMs) {
    const maximumWait = 120000;
    if (waitMs > maximumWait) {
        throw new Error(
            `RateLimit-Reset wait of ${waitMs} ms exceeds the ${maximumWait} ms cap`,
        );
    }
    return currentTimeout + waitMs + 30000;
}

async function settle(page) {
    await page.waitForLoadState('domcontentloaded');
    await page.waitForLoadState('networkidle', { timeout: 15000 }).catch(() => {});
    await page.waitForTimeout(250);
}

async function assertRouteLabels(main, rules) {
    for (const rule of rules) {
        const scope = rule.heading
            ? main.locator('section').filter({
                has: main.page().getByRole('heading', { name: rule.heading, exact: true }),
            })
            : main;
        const labels = scope.locator(rule.selector);
        if (rule.exact) {
            await expect(labels).toHaveText(rule.labels);
            continue;
        }
        for (const [index, label] of rule.labels.entries()) {
            await expect(labels.nth(index)).toHaveText(label);
        }
    }
}

async function assertDesktopHeader(page) {
    const header = page.locator('header');
    for (const label of TASK_MENU_TRIGGERS) {
        await expect(header.getByRole('button', { name: label, exact: true })).toBeVisible();
    }
    await expect(header.getByRole('link', { name: 'About', exact: true })).toBeVisible();
}

export function sheetGroup(label, items) {
    return {
        label: label.trim(),
        items: items.map(sheetLabel),
    };
}

async function shownMoreSheetGroups(dialog) {
    const groups = await dialog.locator('section').all();
    return Promise.all(groups.map(async (group) => sheetGroup(
        await group.locator(':scope > div').first().textContent() || '',
        await group.getByRole('button').allTextContents(),
    )));
}

async function assertMoreSheet(page) {
    const moreButton = page.getByRole('button', { name: 'More', exact: true });
    await moreButton.click();
    const dialog = page.getByRole('dialog', { name: 'All sections' });
    await expect(dialog).toBeVisible();
    const expectedGroups = moreSheetGroups(TOKEN_TAB_ITEMS);
    const shownGroups = await shownMoreSheetGroups(dialog);
    const problems = moreSheetProblems(expectedGroups, shownGroups);
    expect(problems, problems.join('\n')).toEqual([]);

    const find = dialog.getByRole('searchbox', { name: 'Find a section' });
    await expect(find).toBeFocused();
    await find.fill('se');
    const sends = dialog.getByRole('button', { name: /^Sends/ });
    await expect(sends).toBeVisible();
    const filteredGroups = await shownMoreSheetGroups(dialog);
    const filteredProblems = moreSheetProblems(
        moreSheetGroups(TOKEN_TAB_ITEMS, 'se'),
        filteredGroups,
    );
    expect(filteredProblems, filteredProblems.join('\n')).toEqual([]);

    await sends.click();
    await expect(dialog).toBeHidden();
    await expect(page.getByRole('tab', { name: 'Sends', exact: true }))
        .toHaveAttribute('aria-selected', 'true');
}

async function assertMenuSheet(page) {
    const menuButton = page.locator('header').getByRole('button', { name: 'Menu' });
    await menuButton.click();
    const menu = page.getByRole('navigation', { name: 'Menu links' });
    await expect(menu).toBeVisible();
    expect(START_HERE_TILES).toHaveLength(16);
    const menuItems = START_HERE_TILES.map(({ item, label }) => label ?? item);
    const shownTiles = await menu.locator('ul[aria-label$="Start here"] strong').allTextContents();
    expect(sheetProblems('Menu Start here', menuItems, shownTiles)).toEqual([]);
    expect(shownTiles).toHaveLength(menuItems.length);
    await expect(menu.getByRole('link', { name: 'About', exact: true })).toBeVisible();

    const shownRows = (await menu.getByRole('button', { name: /^All \d+ .+ pages$/ })
        .allTextContents()).map((text) => text.trim());
    expect(shownRows).toEqual(PHONE_MENU_ROWS);

    for (const [menuIndex, trigger] of TASK_MENU_TRIGGERS.entries()) {
        const row = menu.getByRole('button', { name: PHONE_MENU_ROWS[menuIndex], exact: true });
        const featured = menu.getByRole('list', {
            name: `${trigger} Start here`,
            exact: true,
        });
        const tiles = START_HERE_TILES.filter(({ menu: menuLabel }) => menuLabel === trigger);
        const featuredLinks = featured.getByRole('link');
        await expect(featuredLinks).toHaveCount(tiles.length);
        await row.click();

        for (const [tileIndex, tile] of tiles.entries()) {
            const expectedHref = await featuredLinks.nth(tileIndex).getAttribute('href');
            expect(expectedHref, `${trigger} ${tile.item} featured href`).not.toBeNull();
            const group = menu.getByRole('list', {
                name: `${tile.group} pages`,
                exact: true,
            });
            const link = group.getByRole('link', { name: tile.item, exact: true });
            await expect(link).toBeVisible();
            await expect(link).toHaveAttribute('href', expectedHref);
        }

        await row.click();
    }
    await menuButton.click();
}

async function interact(page, route, width) {
    if (route.interactive) {
        const load = page.getByRole('button', { name: 'Load interactive content' });
        await expect(load).toBeVisible();
        await load.click();
        await expect(page.getByTitle('Interactive content')).toBeVisible();
    }
    if (width === 390 && route.mobileSheets) {
        await assertMoreSheet(page);
        await assertMenuSheet(page);
    }
}

async function assertPageHealth(page, state, width) {
    const dimensions = await page.evaluate(() => ({
        scrollWidth: document.documentElement.scrollWidth,
        clientWidth: document.documentElement.clientWidth,
    }));
    const tabLabels = await page.getByRole('tab').allTextContents();
    const problems = [
        ...strictRequestProblems(state.attempts),
        ...consoleProblems(state.messages, state.responses),
        ...layoutProblems({ width, ...dimensions, tabLabels }),
    ];
    const origin = new URL(page.url()).origin;
    const unmatched = state.requests.filter((url) => (
        classifyRequest(url, { origin, ...requestRules }).kind === 'unmatched'
    ));
    expect(problems, problems.join('\n')).toEqual([]);
    expect(unmatched, `Requests outside endpoints.json:\n${unmatched.join('\n')}`).toEqual([]);
}

async function visitRoute(page, route, width, testInfo) {
    await page.setViewportSize({ width, height: width === 390 ? 844 : 900 });
    const health = beginHealth(page);
    await waitForRateGate(page);
    await page.goto(route.path);
    const main = page.locator('main');
    try {
        await expect(main).toContainText(route.ready, { timeout: READY_TIMEOUT_MS });
    } catch (error) {
        const failure = rateBudgetFailure(
            await main.textContent(),
            `${route.name} at ${width}px`,
        );
        if (failure !== null) throw new Error(failure, { cause: error });
        throw error;
    }
    await assertRouteLabels(main, route.labelRules);
    if (route.mainSearch === false) {
        await expect(main.getByRole('searchbox')).toHaveCount(0);
    }
    if (width === 1280) await assertDesktopHeader(page);
    await interact(page, route, width);
    await settle(page);
    await assertPageHealth(page, health, width);
    const slug = route.name.toLowerCase().replaceAll(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '');
    await page.screenshot({ path: testInfo.outputPath(`${slug}-${width}.png`), fullPage: true });
}

test.describe('Explorer routes', () => {
    test.describe.configure({ mode: 'serial' });
    for (const width of [1280, 390]) {
        for (const route of ROUTES) {
            test(`${route.name} at ${width}px`, async ({ page }, testInfo) => {
                testInfo.setTimeout(rateGateTimeout(testInfo.timeout, READY_TIMEOUT_MS));
                await visitRoute(page, route, width, testInfo);
            });
        }
    }

    test('midnight theme applies --xc-bg', async ({ page }, testInfo) => {
        await page.setViewportSize({ width: 1280, height: 900 });
        const health = beginHealth(page);
        await waitForRateGate(page);
        await page.goto('/testnet?theme=midnight');
        await expect(page.locator('html')).toHaveAttribute('data-xc-theme', /light|dark/);
        const theme = await page.evaluate(() => fetch('/themes/midnight.json').then((response) => response.json()));
        const result = await page.evaluate(() => ({
            mode: document.documentElement.dataset.xcTheme,
            color: getComputedStyle(document.documentElement).getPropertyValue('--xc-bg'),
        }));
        expect(normalizeColor(result.color)).toBe(normalizeColor(theme.modes[result.mode].tokens['--xc-bg']));
        await settle(page);
        await assertPageHealth(page, health, 1280);
        await page.screenshot({ path: testInfo.outputPath('midnight-theme.png'), fullPage: true });
    });

    test('every page keeps its first box at least 8px under the site header', async ({ page }, testInfo) => {
        testInfo.setTimeout(30 * 60 * 1000);
        await page.setViewportSize({ width: 1280, height: 900 });
        beginHealth(page);
        const violations = [];

        for (const path of GAP_PATHS) {
            await page.goto(path);
            await waitForRateGate(page);
            const main = page.locator('main');
            await expect(main).toBeVisible({ timeout: READY_TIMEOUT_MS });
            await expect(main.getByLabel('Loading page', { exact: true }))
                .toHaveCount(0, { timeout: READY_TIMEOUT_MS });
            await expect(main.locator(':scope > *').first())
                .toBeVisible({ timeout: READY_TIMEOUT_MS });

            const gap = await main.evaluate((mainElement) => {
                const header = document.querySelector('header');
                if (!header) throw new Error('Site header not found');
                const hasVisibleColor = (color) => (
                    color !== 'transparent'
                    && !/^rgba\([^)]*,\s*0(?:\.0+)?\)$/.test(color)
                );
                const firstBox = [...mainElement.querySelectorAll('*')].find((element) => {
                    const rect = element.getBoundingClientRect();
                    const style = getComputedStyle(element);
                    const visibleTopBorder = parseFloat(style.borderTopWidth) > 0
                        && !['none', 'hidden'].includes(style.borderTopStyle)
                        && hasVisibleColor(style.borderTopColor);
                    return rect.height > 8
                        && rect.width > 40
                        && (visibleTopBorder
                            || hasVisibleColor(style.backgroundColor)
                            || ['H1', 'P'].includes(element.tagName));
                });
                if (!firstBox) throw new Error('First content box not found');
                return firstBox.getBoundingClientRect().top
                    - header.getBoundingClientRect().bottom;
            });

            if (gap < 8) violations.push(`${path}: ${gap.toFixed(2)}px`);
        }

        expect(violations, violations.join('\n')).toEqual([]);
    });
});
