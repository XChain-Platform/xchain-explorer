// Copyright © 2025–2026 Dankest, LLC
// Based on XChain Platform by Dankest, LLC – https://dankest.llc
//
// SPDX-License-Identifier: AGPL-3.0-or-later
//
// This file is part of XChain Platform. Licensed under the GNU Affero
// General Public License v3.0 or later; see LICENSE.md. A commercial
// license (without AGPL source-disclosure terms) is available -
// contact legal@dankest.llc.

import { render, screen } from '@testing-library/react';
import { describe, expect, it } from 'vitest';

import { AnchorStrip } from '../../../src/pages/prices/AnchorStrip.jsx';
import { EXPLORER_ICONS } from '../../../src/style-guide/sections/IconsSection.jsx';
import { TOKEN_VALUES } from '../../../src/style-guide/sections/TokensSection.jsx';
import { NOW, PRICE_STATS } from '../../fixtures/priceLanding.js';

const STATS = ['TBTC', 'TDOGE', 'TLTC'].map((coin) => ({
    coin,
    body: PRICE_STATS[coin],
    error: null,
}));

function textOf(view) {
    return view.container.textContent;
}

describe('AnchorStrip', () => {
    it('catalogs its shared icon and hero color tokens', () => {
        const iconNames = EXPLORER_ICONS.map(([name]) => name);
        const tokenValues = Object.fromEntries(TOKEN_VALUES.map(({ name, light, dark }) => (
            [name, { light, dark }]
        )));

        expect(iconNames).toContain('Anchor');
        expect(tokenValues['--xc-hero-bg']).toEqual({ light: '#EEF6FC', dark: '#10213A' });
        expect(tokenValues['--xc-hero-border']).toEqual({ light: '#9DB8D3', dark: '#2B4566' });
        expect(tokenValues['--xc-hero-text']).toEqual({ light: '#0F172A', dark: '#E5EAF2' });
        expect(tokenValues['--xc-hero-text-muted']).toEqual({
            light: 'rgba(15, 23, 42, 0.75)',
            dark: 'rgba(229, 234, 242, 0.85)',
        });
    });

    it('shows the selected chain batch summary and other chain totals', () => {
        const view = render(<AnchorStrip
            network="testnet"
            coin="TDOGE"
            stats={STATS}
            now={NOW}
        />);

        expect(textOf(view)).toContain('4,516 batches anchored on TDOGE');
        expect(textOf(view)).toContain('newest rounds 14,394 to 14,399');
        expect(textOf(view)).toContain('48 min ago');
        expect(textOf(view)).toContain('TBTC 0, TLTC 0');
        expect(screen.getByText('all time')).toBeTruthy();
        expect(view.container.querySelector('.lucide-anchor')).toBeTruthy();
    });

    it('sums a network and identifies the chain with the newest batch', () => {
        const view = render(<AnchorStrip
            network="testnet"
            coin={null}
            stats={STATS}
            now={NOW}
        />);

        expect(textOf(view)).toContain('4,516 batches anchored on Testnet');
        expect(textOf(view)).toContain('newest rounds 14,394 to 14,399 on TDOGE');
        expect(textOf(view)).toContain('TBTC 0, TDOGE 4,516, TLTC 0');
    });

    it('marks a failed chain as unavailable', () => {
        const stats = STATS.map((entry) => (
            entry.coin === 'TLTC'
                ? { coin: entry.coin, body: null, error: new Error('unavailable') }
                : entry
        ));
        const view = render(<AnchorStrip
            network="testnet"
            coin={null}
            stats={stats}
            now={NOW}
        />);

        expect(textOf(view)).toContain('TLTC unavailable');
    });

    it('shows only the unavailable message when the selected chain read failed', () => {
        const stats = STATS.map((entry) => (
            entry.coin === 'TDOGE'
                ? { coin: entry.coin, body: null, error: new Error('unavailable') }
                : entry
        ));
        const view = render(<AnchorStrip
            network="testnet"
            coin="TDOGE"
            stats={stats}
            now={NOW}
        />);

        expect(textOf(view)).toBe('Batch count unavailable right now.');
    });

    it('leaves out the newest window and age when all totals are zero', () => {
        const stats = STATS.map((entry) => ({
            ...entry,
            body: {
                ...entry.body,
                batches: { ...entry.body.batches, total: 0 },
            },
        }));
        const view = render(<AnchorStrip
            network="testnet"
            coin={null}
            stats={stats}
            now={NOW}
        />);

        expect(textOf(view)).toContain('0 batches anchored on Testnet');
        expect(textOf(view)).not.toContain('newest round');
        expect(textOf(view)).not.toContain('48 min ago');
    });

    it('uses the singular label for a single-round window', () => {
        const stats = STATS.map((entry) => (
            entry.coin === 'TDOGE'
                ? {
                    ...entry,
                    body: {
                        ...entry.body,
                        batches: {
                            ...entry.body.batches,
                            newest: {
                                ...entry.body.batches.newest,
                                last_round: entry.body.batches.newest.first_round,
                            },
                        },
                    },
                }
                : entry
        ));
        const view = render(<AnchorStrip
            network="testnet"
            coin="TDOGE"
            stats={stats}
            now={NOW}
        />);

        expect(textOf(view)).toContain('newest round 14,394');
        expect(textOf(view)).not.toContain('newest rounds');
    });
});
