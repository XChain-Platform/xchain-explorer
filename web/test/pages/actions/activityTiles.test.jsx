// Copyright © 2025–2026 Dankest, LLC
// Based on XChain Platform by Dankest, LLC – https://dankest.llc
//
// SPDX-License-Identifier: AGPL-3.0-or-later
//
// This file is part of XChain Platform. Licensed under the GNU Affero
// General Public License v3.0 or later; see LICENSE.md. A commercial
// license (without AGPL source-disclosure terms) is available -
// contact legal@dankest.llc.

import { cleanup, render, within } from '@testing-library/react';
import { afterEach, describe, expect, it } from 'vitest';

import { ActivityTiles } from '../../../src/pages/actions/ActivityTiles.jsx';

afterEach(cleanup);

function renderTiles(overrides = {}) {
    return render(
        <ActivityTiles
            total={{
                value: 7699,
                parts: [
                    { coin: 'TBTC', label: 'Bitcoin', color: '#E07F0A', value: 593 },
                    { coin: 'TLTC', label: 'Litecoin', color: '#6E93D6', value: 82 },
                    { coin: 'TDOGE', label: 'Dogecoin', color: '#AE9223', value: 7024 },
                ],
            }}
            recent={{ h24: 41, senders24: 6, d7: 233, d30: 1017 }}
            latest={{
                coin: 'TDOGE',
                label: 'Dogecoin',
                action: 'PRICE',
                timestamp: 1796425200,
                block: 68139589,
            }}
            mempool={{ pending: 10, chains: ['Bitcoin', 'Litecoin', 'Dogecoin'] }}
            {...overrides}
        />,
    );
}

describe('ActivityTiles', () => {
    it('renders the four labels in order without sheet annotations', () => {
        const view = renderTiles();
        const cards = view.getAllByText(/^(Total actions|Last 24 hours|Latest action|Mempool)$/)
            .map((label) => label.closest('section'));

        expect(cards.map((card) => within(card).getByText(
            /^(Total actions|Last 24 hours|Latest action|Mempool)$/,
        ).textContent)).toEqual(['Total actions', 'Last 24 hours', 'Latest action', 'Mempool']);
        expect(view.queryByText(/needs new endpoint/i)).toBeNull();
    });

    it('shows the summed total, segment, and one badge count per part', () => {
        const view = renderTiles();
        const card = view.getByText('Total actions').closest('section');

        expect(within(card).getByText('7,699')).toBeTruthy();
        expect(within(card).getByRole('img', { name: 'Total actions by chain' })).toBeTruthy();
        expect(within(card).getByText('593')).toBeTruthy();
        expect(within(card).getByText('82')).toBeTruthy();
        expect(within(card).getByText('7,024')).toBeTruthy();
        expect(card.querySelectorAll('[class*="chainBadge"]')).toHaveLength(3);
    });

    it('formats the recent windows and pluralizes the address count', () => {
        const view = renderTiles();

        expect(view.getByText('from 6 addresses')).toBeTruthy();
        expect(view.getByText('233 in 7 days, 1,017 in 30 days')).toBeTruthy();

        view.rerender(
            <ActivityTiles
                total={null}
                recent={{ h24: 1, senders24: 1, d7: 1, d30: 1 }}
                latest={null}
                mempool={null}
            />,
        );
        expect(view.getByText('from 1 address')).toBeTruthy();
    });

    it('shows the latest chain and formatted block text', () => {
        const view = renderTiles();
        const card = view.getByText('Latest action').closest('section');

        expect(view.getByText('PRICE')).toBeTruthy();
        const block = view.getByRole('link', { name: 'block 68,139,589' });
        expect(block.getAttribute('href')).toBe('/TDOGE/block/68139589');
        expect(block.parentElement.textContent).toBe('Dogecoin block 68,139,589');
        expect(card.querySelector('.lucide-dollar-sign')).toBeTruthy();
        expect(card.querySelector('.lucide-circle-dot')).toBeNull();
    });

    it.each([
        ['MESSAGE', 'lucide-message-square'],
        ['SEND', 'lucide-send'],
    ])('shows the own %s icon for the latest action', (action, iconClass) => {
        const view = renderTiles({
            latest: {
                coin: 'TBTC', label: 'Bitcoin', action, timestamp: 1796425200, block: 42,
            },
        });
        const card = view.getByText('Latest action').closest('section');

        expect(card.querySelector(`.${iconClass}`)).toBeTruthy();
        expect(card.querySelector('.lucide-circle-dot')).toBeNull();
    });

    it('describes mempool coverage for three, one, and two chains', () => {
        const view = renderTiles();

        expect(view.getByText('XChain transactions waiting, all three chains')).toBeTruthy();

        view.rerender(
            <ActivityTiles
                total={null}
                recent={null}
                latest={null}
                mempool={{ pending: 3, chains: ['Bitcoin'] }}
            />,
        );
        expect(view.getByText('XChain transactions waiting on Bitcoin')).toBeTruthy();

        view.rerender(
            <ActivityTiles
                total={null}
                recent={null}
                latest={null}
                mempool={{ pending: 4, chains: ['Bitcoin', 'Dogecoin'] }}
            />,
        );
        expect(view.getByText('XChain transactions waiting, Bitcoin and Dogecoin')).toBeTruthy();
    });

    it('distinguishes an unavailable mempool count from an unavailable section', () => {
        const view = renderTiles({
            mempool: { pending: null, chains: ['Bitcoin', 'Litecoin', 'Dogecoin'] },
        });
        const mempool = view.getByText('Mempool').closest('section');

        expect(within(mempool).getByText('–')).toBeTruthy();
        expect(within(mempool).getByText('Mempool count unavailable')).toBeTruthy();

        view.rerender(
            <ActivityTiles total={null} recent={null} latest={null} mempool={null} />,
        );
        expect(within(view.getByText('Mempool').closest('section'))
            .getByText('Unavailable right now')).toBeTruthy();
    });

    it('renders the defined unavailable state for every omitted section', () => {
        const view = render(<ActivityTiles />);
        const labels = ['Total actions', 'Last 24 hours', 'Latest action', 'Mempool'];
        const cards = labels.map((label) => view.getByText(label).closest('section'));

        expect(within(cards[0]).getByText('–')).toBeTruthy();
        expect(within(cards[1]).getByText('–')).toBeTruthy();
        expect(within(cards[2]).getByText('None yet')).toBeTruthy();
        expect(within(cards[3]).getByText('–')).toBeTruthy();
        cards.forEach((card) => {
            expect(within(card).getByText('Unavailable right now')).toBeTruthy();
        });
    });
});
