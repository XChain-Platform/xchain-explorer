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
import { afterEach, describe, expect, it } from 'vitest';

import { GovernanceTiles } from '../../../src/pages/governance/GovernanceTiles.jsx';
import fixture from './governanceStats.fixture.json';

const data = {
    stats: fixture,
    chains: [
        { coin: 'TDOGE', total: 2 },
        { coin: 'TLTC', total: 1 },
        { coin: 'TBTC', total: 0 },
    ],
};

function renderTiles(overrides = {}) {
    return render(
        <GovernanceTiles
            data={data}
            loading={false}
            coin="TDOGE"
            network="testnet"
            proposals={{ total: 0, loading: false, error: null }}
            {...overrides}
        />,
    );
}

function tiles() {
    return screen.getAllByText(/^(Token polls by chain|Open polls|Ballots cast|Proposals)$/)
        .map((label) => label.closest('section'));
}

afterEach(cleanup);

describe('GovernanceTiles', () => {
    it('renders the four tile stories in order', () => {
        renderTiles();

        const [chains, polls, ballots, proposals] = tiles();
        expect(tiles()).toHaveLength(4);
        expect(within(chains).getByText('Token polls by chain')).toBeTruthy();
        expect(within(polls).getByText('Open polls')).toBeTruthy();
        expect(within(ballots).getByText('Ballots cast')).toBeTruthy();
        expect(within(proposals).getByText('Proposals')).toBeTruthy();

        const chainGroup = within(chains).getByRole('group', { name: 'Token polls by chain' });
        const expectedChains = [
            ['Dogecoin', '2', '/TDOGE/governance'],
            ['Litecoin', '1', '/TLTC/governance'],
            ['Bitcoin', '0', '/TBTC/governance'],
        ];
        const links = within(chainGroup).getAllByRole('link');
        expectedChains.forEach(([name, total, href], index) => {
            expect(within(links[index]).getByText(name)).toBeTruthy();
            expect(within(links[index]).getByText(total)).toBeTruthy();
            expect(links[index].getAttribute('href')).toBe(href);
        });
        expect(within(chains).getByText(
            'This page is Dogecoin; polls exist per chain only.',
        )).toBeTruthy();

        expect(within(polls).getByText('0')).toBeTruthy();
        expect(within(polls).getByText('of 2')).toBeTruthy();
        expect(within(ballots).getByText('3')).toBeTruthy();
        expect(within(ballots).getByText('0 in 7 days')).toBeTruthy();
        expect(within(proposals).getByText('0')).toBeTruthy();
        expect(within(proposals).getByText('no testnet data')).toBeTruthy();

        expect(within(chains).getByText('all time')).toBeTruthy();
        expect(within(polls).getByText('now')).toBeTruthy();
        expect(within(ballots).getByText('all time')).toBeTruthy();
        expect(within(proposals).getByText('all time')).toBeTruthy();
    });

    it('does not add a zero-proposal unit on mainnet', () => {
        renderTiles({ network: 'mainnet' });

        const proposals = tiles()[3];
        expect(within(proposals).getByText('0')).toBeTruthy();
        expect(within(proposals).queryByText('no testnet data')).toBeNull();
    });

    it('shows counting copy for unknown poll and ballot totals', () => {
        renderTiles({
            data: {
                ...data,
                stats: { ...fixture, polls: null, ballots: { ...fixture.ballots, total: null } },
            },
        });

        const [, polls, ballots] = tiles();
        expect(within(polls).getByText('Polls on this chain are still being counted.')).toBeTruthy();
        expect(within(ballots).getByText(
            'Ballots on this chain are still being counted.',
        )).toBeTruthy();
        expect(within(polls).queryByText('of 2')).toBeNull();
        expect(within(ballots).queryByText('0 in 7 days')).toBeNull();
    });

    it('shows an error instead of an empty proposal count', () => {
        renderTiles({ proposals: { total: 0, loading: false, error: new Error('unavailable') } });

        const proposals = tiles()[3];
        expect(within(proposals).getByText('Proposals could not be loaded.')).toBeTruthy();
        expect(within(proposals).queryByText('0')).toBeNull();
        expect(within(proposals).queryByText('no testnet data')).toBeNull();
    });

    it('safely renders loading tiles before loader data settles', () => {
        renderTiles({
            data: null,
            loading: true,
            proposals: { total: null, loading: true, error: null },
        });

        expect(screen.getAllByText('Loading')).toHaveLength(4);
        expect(screen.queryByText('Polls on this chain are still being counted.')).toBeNull();
        expect(screen.queryByText('Ballots on this chain are still being counted.')).toBeNull();
    });
});
