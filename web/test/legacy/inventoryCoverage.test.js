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
import { resolve } from 'node:path';
import { describe, expect, it } from 'vitest';

import { pageHref } from '../../src/pages/home/HomePage.jsx';
import { footerColumns } from '../../src/shell/footerLinks.js';
import { resolveLocation } from '../../src/shell/legacy.js';
import { menuLinks } from '../../src/shell/menuLinks.js';
import { matchHref, pageMatchHref } from '../../src/shell/SearchResults.jsx';

const inventory = JSON.parse(readFileSync(
    resolve(process.cwd(), 'web/src/legacy/pageInventory.json'),
    'utf8',
));
const context = {
    legacyBase: 'https://old.example',
    origin: 'https://new.example',
    rememberedNetwork: 'mainnet',
    defaultNetwork: 'testnet',
    coinNetwork: (coin) => (coin === 'TBTC' ? 'testnet' : null),
};

function materialize(path) {
    const query = path === '/{COIN}/market/{QUERY}' ? 'XCHAIN/BTC' : 'XCHAIN';
    return path
        .replace('{COIN}', 'TBTC')
        .replace('{QUERY}', query)
        .replace('{NETWORK}', 'testnet')
        .replace('{ROW_ROOT}', 'ab'.repeat(32));
}

function resolveEntry(entry) {
    return resolveLocation({ pathname: materialize(entry.path), search: '' }, context);
}

function menuHrefs(menu) {
    const taskHrefs = menu.menus.flatMap(({ featured, columns }) => [
        ...featured.map(({ href }) => href),
        ...columns.flatMap((column) => column.flatMap(({ items }) => (
            items.map(({ href }) => href)
        ))),
    ]);

    return [
        menu.home,
        ...menu.phoneNav.map(({ href }) => href),
        menu.history.href,
        ...menu.groups.flatMap(({ items }) => items.map(({ href }) => href)),
        menu.api.href,
        menu.about.href,
        ...taskHrefs,
    ];
}

describe('new-site inventory coverage', () => {
    it('resolves every inventory route to a page, redirect, or ruled special miss', () => {
        inventory.forEach((entry) => {
            const result = resolveEntry(entry);
            if (entry.type === 'special' && entry.status === 'old') {
                expect(result, entry.path).toEqual({ kind: 'notfound' });
            } else {
                expect(['page', 'redirect'], entry.path).toContain(result.kind);
            }
        });
    });

    it('resolves every inventory redirect target to a page', () => {
        inventory.forEach((entry) => {
            const result = resolveEntry(entry);
            if (result.kind !== 'redirect') return;

            expect(
                resolveLocation({ pathname: result.to, search: '' }, context).kind,
                `${entry.path} -> ${result.to}`,
            ).toBe('page');
        });
    });

    it('never sends an inventory route to the old Explorer', () => {
        inventory.forEach((entry) => {
            expect(resolveEntry(entry).kind, entry.path).not.toBe('legacy');
        });
    });

    it('keeps every new-site menu, footer, and in-page href root-relative', () => {
        const menu = menuLinks({ network: 'testnet' });
        const footerHrefs = footerColumns({ network: 'testnet' })
            .flatMap(({ links }) => links.filter(({ external }) => !external))
            .map(({ href }) => href);
        const inPageHrefs = [
            pageHref('TBTC', 'blocks'),
            pageHref('TBTC', 'actions'),
            matchHref({ coin: 'TBTC', type: 'address', row: { address: 'A' } }),
            matchHref({ coin: 'TBTC', type: 'token', row: { tick: 'XCHAIN' } }),
            matchHref({ coin: 'TBTC', type: 'transaction', row: { hash: 'T' } }),
            matchHref({ coin: 'TBTC', type: 'broadcast', row: { action_index: 1 } }),
            matchHref({ coin: 'TBTC', type: 'contract', row: { action_index: 2 } }),
            pageMatchHref({ root: true, path: 'api' }, 'testnet'),
            pageMatchHref({ path: 'blocks' }, 'testnet'),
        ];

        [...menuHrefs(menu), ...footerHrefs, ...inPageHrefs].forEach((href) => {
            expect(href).toMatch(/^\//);
        });
    });
});
