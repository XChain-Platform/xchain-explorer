// Copyright © 2025–2026 Dankest, LLC
// Based on XChain Platform by Dankest, LLC – https://dankest.llc
//
// SPDX-License-Identifier: AGPL-3.0-or-later
//
// This file is part of XChain Platform. Licensed under the GNU Affero
// General Public License v3.0 or later; see LICENSE.md. A commercial
// license (without AGPL source-disclosure terms) is available -
// contact legal@dankest.llc.

import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';

import { DATA_MENU } from '../../src/shell/dataMenu.js';
import { menuCoin, menuLinks } from '../../src/shell/menuLinks.js';
import { TASK_MENUS } from '../../src/shell/taskMenus.js';

const LEGACY_BASE = 'https://explorer.xchain.io';

function legacyHrefs(links) {
    return [
        ...links.phoneNav.map(({ href }) => href),
        links.history.href,
        ...links.groups.flatMap(({ items }) => items.map(({ href }) => href)),
    ];
}

function dataHrefs(links) {
    return [
        links.history.href,
        ...links.groups.flatMap(({ items }) => items.map(({ href }) => href)),
    ];
}

describe('menu links', () => {
    it.each([
        ['testnet', 'TBTC'],
        ['mainnet', 'BTC'],
    ])('uses the network BTC coin on the %s home page', (network, expectedCoin) => {
        const links = menuLinks({ legacyBase: LEGACY_BASE, network });

        expect(menuCoin({ network })).toBe(expectedCoin);
        expect(links.home).toBe(`/${network}`);
        legacyHrefs(links).forEach((href) => {
            expect(href).toContain(`/${expectedCoin}/`);
        });
    });

    it.each([
        ['TDOGE', 'testnet'],
        ['RLTC', 'regtest'],
    ])('uses detail coin %s and links Home to its network', (coin, expectedNetwork) => {
        const links = menuLinks({ legacyBase: LEGACY_BASE, coin, network: 'mainnet' });

        expect(menuCoin({ coin, network: 'mainnet' })).toBe(coin);
        expect(links.home).toBe(`/${expectedNetwork}`);
        legacyHrefs(links).forEach((href) => {
            expect(href).toContain(`/${coin}/`);
        });
    });

    it('falls back from an unknown detail coin to the network BTC coin', () => {
        const links = menuLinks({
            legacyBase: LEGACY_BASE,
            coin: 'XBTC',
            network: 'testnet',
        });

        expect(menuCoin({ coin: 'XBTC', network: 'testnet' })).toBe('TBTC');
        expect(links.home).toBe('/testnet');
        legacyHrefs(links).forEach((href) => {
            expect(href).toContain('/TBTC/');
        });
    });

    it('returns null when neither the coin nor network is known', () => {
        expect(menuCoin({ network: 'unknown' })).toBeNull();
        expect(menuLinks({ legacyBase: LEGACY_BASE, network: 'unknown' })).toBeNull();
    });

    it('normalizes one trailing slash from the legacy base', () => {
        const withoutSlash = menuLinks({ legacyBase: LEGACY_BASE, network: 'mainnet' });
        const withSlash = menuLinks({ legacyBase: `${LEGACY_BASE}/`, network: 'mainnet' });

        expect(withSlash).toEqual(withoutSlash);
    });

    it('builds all Data menu hrefs in source order', () => {
        const links = menuLinks({ legacyBase: LEGACY_BASE, network: 'mainnet' });
        const expectedPaths = [
            DATA_MENU.history.path,
            ...DATA_MENU.groups.flatMap(({ items }) => items.map(({ path }) => path)),
        ];
        const hrefs = dataHrefs(links);

        expect(hrefs).toHaveLength(88);
        expect(hrefs.map((href) => href.split('/').at(-1))).toEqual(expectedPaths);
        expect(links.groups.map(({ label }) => label)).toEqual(
            DATA_MENU.groups.map(({ label }) => label),
        );
    });

    it('builds the four task menus in their ruled columns', () => {
        const links = menuLinks({ legacyBase: LEGACY_BASE, network: 'mainnet' });

        expect(Object.isFrozen(links)).toBe(true);
        expect(Object.isFrozen(links.menus)).toBe(true);
        expect(links.nav).toEqual([]);
        expect(Object.isFrozen(links.nav)).toBe(true);
        expect(links.menus.map(({ label }) => label)).toEqual(
            TASK_MENUS.map(({ label }) => label),
        );
        expect(links.menus.map(({ columns }) => (
            columns.map((column) => column.map(({ label }) => label))
        ))).toEqual(TASK_MENUS.map(({ columns }) => columns));
        expect(links.phoneNav.map(({ label }) => label)).toEqual([
            'Tokens',
            'Actions',
            'Markets',
            'Validators',
        ]);
    });

    it('builds featured and grouped task links with the selected coin', () => {
        const links = menuLinks({
            legacyBase: LEGACY_BASE,
            network: 'testnet',
            preferredCoin: 'TDOGE',
        });
        const taskLinks = links.menus.flatMap(({ featured, columns }) => [
            ...featured,
            ...columns.flatMap((column) => column.flatMap(({ items }) => items)),
        ]);

        taskLinks.forEach(({ label: itemLabel, href }) => {
            if (itemLabel === 'API') {
                expect(href).toBe(`${LEGACY_BASE}/api`);
            } else {
                expect(href).toMatch(/^https:\/\/explorer\.xchain\.io\/TDOGE\//);
            }
        });
    });

    it('links API and About at the legacy root', () => {
        const links = menuLinks({ legacyBase: LEGACY_BASE, network: 'mainnet' });

        expect(links.api).toEqual({ label: 'API', href: 'https://explorer.xchain.io/api' });
        expect(links.about).toEqual({
            label: 'About',
            href: 'https://explorer.xchain.io/about',
        });
    });

    it('contains no frozen endpoint route strings', () => {
        const source = readFileSync('web/src/shell/menuLinks.js', 'utf8');

        expect(source).not.toContain('/api/');
        expect(source).not.toContain('/icon/');
        expect(source).not.toContain('/relay');
    });
});
