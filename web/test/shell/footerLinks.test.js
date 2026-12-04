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

import {
    FOOTER_BLURB,
    FOOTER_COPYRIGHT,
    FOOTER_TRADEMARK,
    footerColumns,
    SOCIAL_LINKS,
} from '../../src/shell/footerLinks.js';
import { listConfig } from '../../src/templates/listRegistry.js';

const LEGACY_BASE = 'https://old.example/';

function listHref(network, coin, path) {
    const root = listConfig(path)?.multiChain === true ? network : coin;
    return `/${root}/${path}`;
}

describe('footer links', () => {
    it('builds the footer columns in design order', () => {
        const columns = footerColumns({ legacyBase: LEGACY_BASE, network: 'testnet' });

        expect(columns.map(({ heading }) => heading)).toEqual([
            'Explorer',
            'XChain',
            'Legal',
        ]);
        expect(columns.map(({ links }) => links.map(({ label, href }) => [label, href])))
            .toEqual([
                [
                    ['Home', '/testnet'],
                    ['Tokens', listHref('testnet', 'TBTC', 'tokens')],
                    ['Actions', listHref('testnet', 'TBTC', 'actions')],
                    ['Markets', listHref('testnet', 'TBTC', 'markets')],
                    ['Validators', listHref('testnet', 'TBTC', 'validators')],
                    ['API', '/api'],
                    ['About', '/about'],
                ],
                [
                    ['Open the wallet', 'https://wallet.xchain.io'],
                    ['Get started', 'https://xchain.io/get-started'],
                    ['How it works', 'https://xchain.io/learn/'],
                    ['Documentation', 'https://docs.xchain.io'],
                    ['White paper', 'https://docs.xchain.io/whitepaper'],
                    ['Run a node', 'https://xchain.io/run-a-node'],
                ],
                [
                    ['Terms of Use', '/terms'],
                    ['Privacy Policy', '/privacy'],
                    ['Licensing', 'https://docs.xchain.io/legal/'],
                    ['Trademark', 'https://docs.xchain.io/legal/trademark'],
                    ['Contact', 'https://xchain.io/contact/'],
                ],
            ]);
    });

    it('marks only destinations outside the explorer and legacy origins external', () => {
        const columns = footerColumns({ legacyBase: LEGACY_BASE, network: 'testnet' });
        const [explorer, xchain, legal] = columns;

        expect(explorer.links.map(({ external }) => external)).toEqual(
            Array(explorer.links.length).fill(false),
        );
        expect(xchain.links.map(({ external }) => external)).toEqual(
            Array(xchain.links.length).fill(true),
        );
        expect(legal.links.map(({ external }) => external)).toEqual([
            false,
            false,
            true,
            true,
            true,
        ]);
        expect(SOCIAL_LINKS.every(({ external }) => external)).toBe(true);
    });

    it('exports the social destinations and footer copy', () => {
        expect(SOCIAL_LINKS.map(({ label, href }) => [label, href])).toEqual([
            ['X', 'https://x.com/xchain_io'],
            ['Telegram', 'https://t.me/XChainPlatform'],
            ['GitHub', 'https://github.com/XChain-Platform'],
        ]);
        expect(FOOTER_BLURB).toBe(
            'An open source token platform for any blockchain. Live today on Bitcoin, Litecoin and Dogecoin, with no sidechains and native cross-chain swaps.',
        );
        expect(FOOTER_COPYRIGHT).toBe(
            '© 2025–2026 Dankest, LLC.',
        );
        expect(FOOTER_TRADEMARK).toEqual({
            text: 'XChain is a trademark of',
            owner: 'Dankest, LLC',
            href: 'https://dankest.llc',
            mark: '/images/dankest-mark.png',
        });
    });

    it('freezes exported and returned data', () => {
        const columns = footerColumns({ legacyBase: LEGACY_BASE, network: 'testnet' });

        expect(Object.isFrozen(SOCIAL_LINKS)).toBe(true);
        expect(Object.isFrozen(FOOTER_TRADEMARK)).toBe(true);
        SOCIAL_LINKS.forEach((link) => expect(Object.isFrozen(link)).toBe(true));
        expect(Object.isFrozen(columns)).toBe(true);
        columns.forEach((column) => {
            expect(Object.isFrozen(column)).toBe(true);
            expect(Object.isFrozen(column.links)).toBe(true);
            column.links.forEach((link) => expect(Object.isFrozen(link)).toBe(true));
        });
    });

    it('returns null for an unsupported network', () => {
        expect(footerColumns({ legacyBase: LEGACY_BASE, network: 'devnet' })).toBeNull();
    });

    it('does not depend on the icon package', () => {
        const source = readFileSync('web/src/shell/footerLinks.js', 'utf8');

        expect(source).not.toContain('lucide-react');
    });
});
