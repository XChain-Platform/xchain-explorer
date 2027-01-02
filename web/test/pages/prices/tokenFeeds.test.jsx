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
import { cleanup, fireEvent, render, within } from '@testing-library/react';
import { afterEach, describe, expect, it } from 'vitest';
import { TokenFeeds } from '../../../src/pages/prices/TokenFeeds.jsx';
import { EXPLORER_ICONS } from '../../../src/style-guide/sections/IconsSection.jsx';
import { TOKEN_VALUES } from '../../../src/style-guide/sections/TokensSection.jsx';
import {
    NOW,
    PRICE_STATS,
    PRICE_STATS_NO_ORACLE,
} from '../../fixtures/priceLanding.js';

afterEach(cleanup);

const stylesheet = readFileSync(
    'web/src/pages/prices/tokenFeeds.module.css',
    'utf8',
);

function feedData(body = PRICE_STATS.TDOGE) {
    return { coin: 'TDOGE', body };
}

describe('TokenFeeds', () => {
    it('catalogs its shared icon and raised-surface token', () => {
        expect(EXPLORER_ICONS.some(([name]) => name === 'Link2')).toBe(true);
        expect(TOKEN_VALUES.find(({ name }) => name === '--xc-surface-raised')).toEqual({
            name: '--xc-surface-raised',
            light: '#FFFFFF',
            dark: '#1B2231',
            paint: true,
        });
    });

    it('renders the heading, window, and served feed cards with network-aware links', () => {
        const view = render(<TokenFeeds network="testnet" feeds={feedData()} now={NOW} />);

        expect(view.getByRole('heading', { level: 2, name: 'Token price feeds' })).toBeTruthy();
        expect(view.getByRole('heading', { level: 2 }).querySelector('svg').getAttribute('width'))
            .toBe('16');
        expect(view.getByText('all time')).toBeTruthy();
        expect(view.getAllByRole('heading', { level: 3 }).map((heading) => heading.textContent))
            .toEqual(['MGRTEST/USD', '^10/USD', 'FLAM1N-H0T-CHEET0S/USD']);

        const first = view.getByRole('heading', { level: 3, name: /MGRTEST ?\/USD/ })
            .closest('article');
        expect(within(first).getByText('published on DOGE')).toBeTruthy();
        expect(within(first).getByText('0.1 USD')).toBeTruthy();
        expect(within(first).getByText(/4 updates, last 10 days ago, by/)).toBeTruthy();
        const [dogeToken, dogeAddress] = within(first).getAllByRole('link');
        expect(dogeToken.getAttribute('href')).toBe('/TDOGE/token/MGRTEST');
        expect(dogeAddress.getAttribute('title')).toBe('ndDEAAyn7DcGeaQ6chBWH2vaSdYAXVGNhc');
        expect(dogeAddress.getAttribute('href'))
            .toBe('/TDOGE/address/ndDEAAyn7DcGeaQ6chBWH2vaSdYAXVGNhc');

        const second = view.getByRole('heading', { level: 3, name: /\^10 ?\/USD/ })
            .closest('article');
        expect(within(second).getByText(/1 update, last 60 days ago, by/)).toBeTruthy();
        expect(within(second).getAllByRole('link').map((link) => link.getAttribute('href')))
            .toEqual(['/TLTC/token/%5E10', '/TLTC/address/tltc1q4w84f4772kj0jmwxtya0d7a99v725xuetx509n']);
        expect(view.queryByRole('link', { name: /See all/ })).toBeNull();
    });

    it('falls back to the default icon after an image error', () => {
        const view = render(<TokenFeeds network="testnet" feeds={feedData()} now={NOW} />);
        const first = view.getByRole('heading', { level: 3, name: /MGRTEST ?\/USD/ })
            .closest('article');
        const icon = first.querySelector('img');

        expect(icon.getAttribute('src')).toBe('/icon/DOGE/testnet/MGRTEST.png');
        expect(icon.getAttribute('width')).toBe('28');
        expect(icon.getAttribute('height')).toBe('28');
        fireEvent.error(icon);
        expect(icon.getAttribute('src')).toBe('/icon/default.png');
    });

    it('links to every update when the response reports more feeds than the cards shown', () => {
        const body = structuredClone(PRICE_STATS.TDOGE);
        body.feeds_total = body.feeds.length + 1;
        body.updates = 8;
        const view = render(
            <TokenFeeds network="testnet" feeds={{ coin: 'T/DOGE', body }} now={NOW} />,
        );

        const link = view.getByRole('link', { name: 'See all 8 oracle price updates' });
        expect(link.getAttribute('href')).toBe('/T%2FDOGE/oracle_prices');
    });

    it('marks a feed whose effective time is later than now', () => {
        const body = structuredClone(PRICE_STATS.TDOGE);
        body.feeds[0].effective_at = NOW + 1;
        const view = render(<TokenFeeds network="testnet" feeds={feedData(body)} now={NOW} />);
        const first = view.getByRole('heading', { level: 3, name: /MGRTEST ?\/USD/ })
            .closest('article');

        expect(first.querySelector('p').textContent.endsWith(', not yet in effect')).toBe(true);
    });

    it('shows unavailable states for missing and unavailable feed responses', () => {
        const missing = render(<TokenFeeds network="testnet" feeds={null} now={NOW} />);
        expect(missing.getByText('Token price feeds unavailable right now.')).toBeTruthy();
        missing.unmount();

        const unavailable = render(
            <TokenFeeds network="testnet" feeds={feedData(PRICE_STATS_NO_ORACLE)} now={NOW} />,
        );
        expect(unavailable.getByText('Token price feeds unavailable right now.')).toBeTruthy();
    });

    it('shows the empty line when the oracle has not published feeds', () => {
        const body = structuredClone(PRICE_STATS.TDOGE);
        body.feeds = [];
        body.feeds_total = 0;
        const view = render(<TokenFeeds network="testnet" feeds={feedData(body)} now={NOW} />);

        expect(view.getByText('No token price feeds published yet.')).toBeTruthy();
        expect(view.queryByRole('article')).toBeNull();
    });

    it('keeps the specified token-only three-column and responsive card styling', () => {
        expect(stylesheet).toMatch(
            /\.grid\s*\{[^}]*grid-template-columns:\s*repeat\(3, minmax\(0, 1fr\)\)/s,
        );
        expect(stylesheet).toMatch(/\.grid\s*\{[^}]*gap:\s*var\(--xc-space-4\)/s);
        expect(stylesheet).toMatch(/\.card\s*\{[^}]*background:\s*var\(--xc-surface-raised\)/s);
        expect(stylesheet).toMatch(/\.card\s*\{[^}]*border:\s*1px solid var\(--xc-border\)/s);
        expect(stylesheet).toMatch(/\.card\s*\{[^}]*padding:\s*var\(--xc-space-4\)/s);
        expect(stylesheet).toMatch(
            /@media \(max-width: 899px\)[\s\S]*grid-template-columns:\s*minmax\(0, 1fr\)/,
        );
        expect(stylesheet).not.toMatch(/#[0-9a-f]{3,8}|rgba?\(/i);
    });
});
