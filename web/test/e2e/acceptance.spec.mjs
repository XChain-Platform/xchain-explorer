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

import { test, expect } from '@playwright/test';
import { dollarWithin, normalizeColor } from './acceptanceChecks.mjs';

function firstRow(body) {
    if (Array.isArray(body)) return body[0] ?? null;
    return body?.data?.[0] ?? body?.tokens?.[0] ?? body?.results?.[0] ?? null;
}

function tokenOwner(token) {
    return token?.owner ?? token?.info?.owner ?? token?.address ?? null;
}

test.describe('Preview acceptance', () => {
    test.describe.configure({ mode: 'serial' });

    test('high-contrast theme applies --xc-text', async ({ page }, testInfo) => {
        await page.emulateMedia({ colorScheme: 'light' });
        await page.goto('/testnet?theme=high-contrast');
        await expect(page.locator('html')).toHaveAttribute('data-xc-theme', 'light');
        const theme = await page.evaluate(() => fetch('/themes/high-contrast.json').then((response) => response.json()));
        const result = await page.evaluate(() => ({
            mode: document.documentElement.dataset.xcTheme,
            background: getComputedStyle(document.documentElement).getPropertyValue('--xc-bg'),
            text: getComputedStyle(document.documentElement).getPropertyValue('--xc-text'),
        }));
        expect(normalizeColor(result.text)).toBe(normalizeColor(theme.modes[result.mode].tokens['--xc-text']));
        expect(normalizeColor(result.background)).toBe(normalizeColor('#FFFFFF'));
        await page.screenshot({ path: testInfo.outputPath('high-contrast-theme.png'), fullPage: true });
    });

    test('Mainnet confirmed balance carries a dollar value', async ({ page, request }, testInfo) => {
        const [tokensResponse, networkResponse] = await Promise.all([
            request.get('/BTC/api/tokens?limit=1'),
            request.get('/BTC/api/network'),
        ]);
        expect(tokensResponse.ok()).toBe(true);
        expect(networkResponse.ok()).toBe(true);
        const token = firstRow(await tokensResponse.json());
        const owner = tokenOwner(token);
        expect(owner).toBeTruthy();
        const network = await networkResponse.json();

        await page.goto(`/BTC/address/${encodeURIComponent(owner)}`);
        const label = page.locator('dt').filter({ hasText: /^Confirmed balance$/ });
        await expect(label).toBeVisible();
        const value = label.locator('xpath=following-sibling::dd[1]');
        const text = await value.innerText();
        const addressResponse = await request.get(`/BTC/api/address/${encodeURIComponent(owner)}`);
        expect(addressResponse.ok()).toBe(true);
        const address = await addressResponse.json();
        const check = dollarWithin(text, address?.balances?.confirmed, network?.coin?.price?.usd);
        expect(check.ok, JSON.stringify(check)).toBe(true);
        await page.screenshot({ path: testInfo.outputPath('mainnet-owner-address.png'), fullPage: true });
    });
});
