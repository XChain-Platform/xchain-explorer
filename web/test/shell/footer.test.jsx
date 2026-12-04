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
import {
    cleanup, render, screen, within,
} from '@testing-library/react';
import { afterEach, describe, expect, it } from 'vitest';
import { Footer } from '../../src/shell/Footer.jsx';
import { listConfig } from '../../src/templates/listRegistry.js';

function listHref(network, coin, path) {
    const root = listConfig(path)?.multiChain === true ? network : coin;
    return `/${root}/${path}`;
}

const EXPLORER_LINKS = [
    ['Home', '/testnet'],
    ['Tokens', listHref('testnet', 'TBTC', 'tokens')],
    ['Actions', listHref('testnet', 'TBTC', 'actions')],
    ['Markets', listHref('testnet', 'TBTC', 'markets')],
    ['Validators', listHref('testnet', 'TBTC', 'validators')],
    ['API', '/api'],
    ['About', '/about'],
];

const XCHAIN_LINKS = [
    ['Open the wallet', 'https://wallet.xchain.io'],
    ['Get started', 'https://xchain.io/get-started'],
    ['How it works', 'https://xchain.io/learn/'],
    ['Documentation', 'https://docs.xchain.io'],
    ['White paper', 'https://docs.xchain.io/whitepaper'],
    ['Run a node', 'https://xchain.io/run-a-node'],
];

const LEGAL_LINKS = [
    ['Terms of Use', '/terms'],
    ['Privacy Policy', '/privacy'],
    ['Licensing', 'https://docs.xchain.io/legal/'],
    ['Trademark', 'https://docs.xchain.io/legal/trademark'],
    ['Contact', 'https://xchain.io/contact/'],
];

const SOCIAL_LINKS = [
    ['X', 'https://x.com/xchain_io'],
    ['Telegram', 'https://t.me/XChainPlatform'],
    ['GitHub', 'https://github.com/XChain-Platform'],
];

afterEach(() => {
    cleanup();
});

describe('footer', () => {
    it('renders every ruled link with its href and icon', () => {
        render(<Footer network="testnet" legacyBase="https://legacy.example/" />);

        expect(screen.getAllByRole('heading').map((heading) => heading.textContent)).toEqual([
            'Explorer', 'XChain', 'Legal',
        ]);
        const explorer = screen.getByRole('heading', { name: 'Explorer' }).closest('section');
        expect(within(explorer).getAllByRole('link').map((link) => [
            link.textContent,
            link.getAttribute('href'),
        ])).toEqual(EXPLORER_LINKS);
        [...EXPLORER_LINKS, ...XCHAIN_LINKS, ...LEGAL_LINKS, ...SOCIAL_LINKS].forEach(
            ([label, href]) => {
                const link = screen.getByRole('link', { name: label });
                expect(link.getAttribute('href'), label).toBe(href);
                expect(link.querySelector('svg'), label).toBeTruthy();
                if (href.startsWith('http')) {
                    expect(link.getAttribute('target'), label).toBe('_blank');
                    expect(link.getAttribute('rel'), label).toBe('noopener');
                }
            },
        );
    });

    it('renders the brand and footer copy', () => {
        render(<Footer network="testnet" />);

        expect(screen.getByRole('img', { name: 'XChain Explorer' })).toBeTruthy();
        expect(screen.getByText(
            'An open source token platform for any blockchain. Live today on Bitcoin, '
            + 'Litecoin and Dogecoin, with no sidechains and native cross-chain swaps.',
        )).toBeTruthy();
        expect(screen.getByText(
            '© 2025–2026 Dankest, LLC.',
        )).toBeTruthy();
    });

    it('does not render a Back to top button', () => {
        render(<Footer network="testnet" />);

        expect(screen.queryByRole('button', { name: 'Back to top' })).toBeNull();
    });

    it('links the trademark copy and Dankest mark to its owner', () => {
        render(<Footer network="testnet" />);

        const link = screen.getByRole('link', {
            name: 'XChain is a trademark of Dankest, LLC',
        });

        expect(link.getAttribute('href')).toBe('https://dankest.llc');
        expect(link.getAttribute('target')).toBe('_blank');
        expect(link.getAttribute('rel')).toBe('noopener');
        expect(link.textContent).toBe('XChain is a trademark of Dankest, LLC');
        expect(link.querySelector('strong')?.textContent).toBe('Dankest, LLC');
        expect(link.querySelector('img')).toMatchObject({
            alt: '',
            width: 18,
            height: 18,
        });
        expect(link.querySelector('img')?.getAttribute('src')).toBe('/images/dankest-mark.png');
    });

    it('renders the exact copyright at the right', () => {
        render(<Footer network="testnet" />);

        expect(screen.getByText('© 2025–2026 Dankest, LLC.').textContent)
            .toBe('© 2025–2026 Dankest, LLC.');
    });

    it('pins the ruled desktop and phone layouts', () => {
        const css = readFileSync(
            resolve(process.cwd(), 'web/src/shell/footer.module.css'),
            'utf8',
        );

        expect(css).toMatch(/grid-template-columns:\s*1\.6fr repeat\(3, minmax\(0, 1fr\)\)/);
        expect(css).toMatch(/\.brand img\s*\{[\s\S]*?height:\s*40px/);
        expect(css).toMatch(/\.socials a\s*\{[\s\S]*?width:\s*34px[\s\S]*?height:\s*34px/);
        expect(css).toMatch(/@media \(max-width: 720px\)[\s\S]*?grid-template-columns:\s*repeat\(2, minmax\(0, 1fr\)\)/);
        expect(css).toMatch(/@media \(max-width: 720px\)[\s\S]*?\.brand\s*\{[\s\S]*?grid-column:\s*1 \/ -1/);
    });
});
