// Copyright © 2025–2026 Dankest, LLC
// Based on XChain Platform by Dankest, LLC – https://dankest.llc
//
// SPDX-License-Identifier: AGPL-3.0-or-later
//
// This file is part of XChain Platform. Licensed under the GNU Affero
// General Public License v3.0 or later; see LICENSE.md. A commercial
// license (without AGPL source-disclosure terms) is available -
// contact legal@dankest.llc.

import { cleanup, render, screen, within } from '@testing-library/react';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { AboutPage } from '../../src/pages/about/AboutPage.jsx';

const release = Object.freeze({
    tag: 'v0.28.2',
    url: 'https://github.com/XChain-Platform/xchain-node/releases/tag/v0.28.2',
    publishedAt: '2026-11-25T12:00:00.000Z',
    repos: 14,
});

function section(name) {
    return screen.getByRole('heading', { name }).closest('section');
}

afterEach(() => {
    cleanup();
    vi.useRealTimers();
    vi.unstubAllGlobals();
});

describe('AboutPage', () => {
    it('renders the sections in order with the required item counts', () => {
        vi.stubGlobal('__XCHAIN_RELEASE__', release);
        render(<AboutPage network="testnet" />);

        const main = screen.getByRole('main');
        expect([...main.querySelector('aside').nextElementSibling.querySelectorAll('h1, h2')]
            .map((node) => node.textContent)).toEqual([
            'The project',
            "Dankest's role: steward",
            'Get involved',
            'Join the community',
        ]);
        expect(within(section('The project')).getAllByText(
            /Open source|Community driven|Fees stay with XChain|Anyone can build/,
            { selector: 'strong' },
        ))
            .toHaveLength(4);
        expect(within(section("Dankest's role: steward")).getAllByText(
            /Holds the trademark|Runs public services|Maintains the code|Builds on XChain/,
            { selector: 'strong' },
        ))
            .toHaveLength(4);
        expect(within(section('Get involved')).getAllByRole('link')).toHaveLength(4);
    });

    it('renders one page heading in a header before the layout', () => {
        vi.stubGlobal('__XCHAIN_RELEASE__', null);
        render(<AboutPage network="testnet" />);

        const main = screen.getByRole('main');
        const heading = within(main).getByRole('heading', { level: 1, name: 'About XChain' });
        expect(within(main).getAllByRole('heading', { level: 1 })).toHaveLength(1);
        expect(heading.closest('header')).toBeTruthy();
        expect(heading.closest('header').nextElementSibling).toBe(main.querySelector('[class*="layout"]'));
    });

    it('renders the introductory card without a heading', () => {
        vi.stubGlobal('__XCHAIN_RELEASE__', null);
        render(<AboutPage network="testnet" />);

        const lead = screen.getByText(/^XChain is an open source token platform/);
        const introduction = lead.closest('section');
        expect(introduction).toBeTruthy();
        expect(within(introduction).queryByRole('heading')).toBeNull();
    });

    it.each([
        [release, ['Project', 'Chains', 'License', 'Latest release', 'Code']],
        [null, ['Project', 'Chains', 'License']],
    ])('renders the exact sidebar labels for release data %s', (releaseData, labels) => {
        vi.stubGlobal('__XCHAIN_RELEASE__', releaseData);
        render(<AboutPage network="testnet" />);

        expect([...screen.getByRole('complementary').querySelectorAll('dt')]
            .map((node) => node.textContent)).toEqual(labels);
    });

    it('does not read from a client passed to the page', () => {
        vi.stubGlobal('__XCHAIN_RELEASE__', null);
        const client = { read: vi.fn() };
        render(<AboutPage network="testnet" client={client} />);

        expect(client.read).not.toHaveBeenCalled();
    });

    it('links every feature to the visitor network BTC coin', () => {
        vi.stubGlobal('__XCHAIN_RELEASE__', null);
        render(<AboutPage network="testnet" />);

        const expected = {
            Tokens: '/TBTC/tokens',
            'Decentralized exchange': '/TBTC/orders',
            Dispensers: '/TBTC/dispensers',
            'Smart contracts': '/TBTC/contracts',
            Staking: '/TBTC/stakes',
            Oracles: '/TBTC/prices',
            'Cross-chain calls': '/TBTC/executions',
            'X-Bridge': '/TBTC/bridge-transfers',
        };
        Object.entries(expected).forEach(([name, href]) => {
            expect(screen.getByRole('link', { name: new RegExp(`^${name}`) }).getAttribute('href'))
                .toBe(href);
        });
    });

    it('renders every external destination and no Issues link', () => {
        vi.stubGlobal('__XCHAIN_RELEASE__', release);
        render(<AboutPage network="mainnet" />);

        const expected = [
            ['Open the wallet', 'https://wallet.xchain.io'],
            ['View the code', 'https://github.com/XChain-Platform'],
            ['Visit xchain.io', 'https://xchain.io'],
            ['Suggest a feature', 'https://github.com/orgs/XChain-Platform/discussions/categories/ideas'],
            ['Ask a question', 'https://github.com/orgs/XChain-Platform/discussions/categories/q-a'],
            ['Send a pull request', 'https://github.com/XChain-Platform'],
            ['Run a node', 'https://xchain.io/run-a-node'],
            ['X', 'https://x.com/xchain_io'],
            ['Telegram', 'https://t.me/XChainPlatform'],
            ['GitHub Discussions', 'https://github.com/orgs/XChain-Platform/discussions'],
        ];
        expected.forEach(([, href]) => {
            expect(document.querySelector(`a[href="${href}"]`)).toBeTruthy();
        });
        expect([...document.querySelectorAll('a[href]')]
            .some((link) => link.getAttribute('href').includes('/issues'))).toBe(false);
    });

    it('shows the release tag only, its age, its destination, and the repository count', () => {
        vi.useFakeTimers();
        vi.setSystemTime(new Date('2026-12-03T12:00:00.000Z'));
        vi.stubGlobal('__XCHAIN_RELEASE__', release);
        render(<AboutPage network="testnet" />);

        const link = screen.getByRole('link', { name: 'v0.28.2' });
        expect(link.getAttribute('href')).toBe(release.url);
        expect(link.textContent).toBe('v0.28.2');
        expect(screen.queryByText('xchain-node')).toBeNull();
        expect(screen.getByText('8 days ago')).toBeTruthy();
        expect(screen.getByRole('link', { name: '14 public repositories' }).getAttribute('href'))
            .toBe('https://github.com/XChain-Platform');
    });

    it.each([null, undefined])('hides release and Code rows when release data is %s', (value) => {
        vi.stubGlobal('__XCHAIN_RELEASE__', value);
        render(<AboutPage network="testnet" />);

        expect(screen.queryByText('Latest release')).toBeNull();
        expect(screen.queryByText('Code', { selector: 'dt' })).toBeNull();
        expect(screen.queryByRole('link', { name: /public repositories/ })).toBeNull();
    });
});
