// Copyright © 2025–2026 Dankest, LLC
// Based on XChain Platform by Dankest, LLC – https://dankest.llc
//
// SPDX-License-Identifier: AGPL-3.0-or-later
//
// This file is part of XChain Platform. Licensed under the GNU Affero
// General Public License v3.0 or later; see LICENSE.md. A commercial
// license (without AGPL source-disclosure terms) is available -
// contact legal@dankest.llc.

import { act, cleanup, render, screen, within } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

import { ComposedPage, composedConfig } from '../../../src/templates/composed.js';
import fixture from './governanceStats.fixture.json';

const governanceConfig = composedConfig('governance');

function statsFor(coin, current = fixture) {
    const totals = { TBTC: 0, TDOGE: 2, TLTC: 1 };
    if (coin === 'TDOGE') return current;
    return {
        ...fixture,
        coin,
        polls: { ...fixture.polls, total: totals[coin] },
    };
}

function pollsResponse() {
    return {
        data: [
            fixture.latest,
            {
                ...fixture.latest,
                poll_index: 5700,
                block_index: 67973211,
                timestamp: 1791302220,
                tick: 'PLGDOGE',
                question: 'DOGE side working?',
                end_block: 67980000,
                winning_option: null,
            },
        ],
        total: 2,
    };
}

function pageClient({
    stats = fixture,
    statsError = null,
    proposalsError = null,
} = {}) {
    return {
        read: vi.fn((endpoint, { COIN }) => {
            if (endpoint === 'governanceStats') {
                if (COIN === 'TDOGE' && statsError) return Promise.reject(statsError);
                return Promise.resolve(statsFor(COIN, stats));
            }
            if (endpoint === 'polls') return Promise.resolve(pollsResponse());
            if (endpoint === 'governanceProposals') {
                return proposalsError
                    ? Promise.reject(proposalsError)
                    : Promise.resolve({ data: [], total: 0 });
            }
            if (endpoint === 'mempool') return Promise.resolve({ data: [], total: 0 });
            return Promise.reject(new Error(`Unexpected endpoint: ${endpoint}`));
        }),
    };
}

async function renderPage(client, pageConfig = governanceConfig) {
    let view;
    await act(async () => {
        view = render(
            <ComposedPage
                client={client}
                coin="TDOGE"
                network="testnet"
                pageConfig={pageConfig}
            />,
        );
        await Promise.resolve();
    });
    return view;
}

function follows(first, second) {
    return Boolean(first.compareDocumentPosition(second) & Node.DOCUMENT_POSITION_FOLLOWING);
}

function tile(label) {
    return screen.getByText(label).closest('section');
}

function expectStillCounting(card) {
    expect(within(card).getByText('Still counting')).toBeTruthy();
    expect(within(card).queryByText('0')).toBeNull();
    expect(card.textContent).not.toMatch(/[-\u2013\u2014]/);
    expect([...card.querySelectorAll('div, p, span, strong')].some((element) => (
        element.children.length === 0 && element.textContent.trim() === ''
    ))).toBe(false);
}

beforeEach(() => {
    vi.useFakeTimers();
    vi.setSystemTime(new Date('2026-12-05T12:00:00Z'));
});

afterEach(() => {
    cleanup();
    vi.useRealTimers();
});

describe('governance composed page', () => {
    it('renders the chain split, poll story, and source tables in order', async () => {
        const client = pageClient();
        await renderPage(client);

        const title = screen.getByRole('heading', { level: 1, name: 'Governance' });
        const chains = tile('Token polls by chain');
        const polls = tile('Open polls');
        const ballots = tile('Ballots cast');
        const proposals = tile('Proposals');
        const latest = screen.getByRole('heading', { level: 3, name: 'Latest result' });
        const timeline = screen.getByRole('heading', {
            level: 3,
            name: 'How the latest poll played out',
        });
        const listTitle = screen.getByRole('heading', { level: 2, name: 'Polls and proposals' });
        const tables = screen.getAllByRole('table');

        expect([title, chains, polls, ballots, proposals, latest, timeline, listTitle, ...tables]
            .every((node, index, nodes) => index === 0 || follows(nodes[index - 1], node)))
            .toBe(true);

        const chainGroup = within(chains).getByRole('group', { name: 'Token polls by chain' });
        expect(within(chainGroup).getAllByRole('link').map((link) => link.textContent)).toEqual([
            'Dogecoin2',
            'Litecoin1',
            'Bitcoin0',
        ]);
        expect(within(polls).getByText('0')).toBeTruthy();
        expect(within(polls).getByText('of 2')).toBeTruthy();
        expect(within(ballots).getByText('3')).toBeTruthy();
        expect(within(ballots).getByText('0 in 7 days')).toBeTruthy();
        expect(within(proposals).getByText('0')).toBeTruthy();
        expect(within(proposals).getByText('no testnet data')).toBeTruthy();
        expect(within(latest.closest('section')).getByText(
            'QA: delegation and ballot replacement test',
        )).toBeTruthy();
        expect(screen.getByRole('list', { name: 'Poll timeline' }).children).toHaveLength(6);
        expect(screen.getByText('Dogecoin (TDOGE), newest first')).toBeTruthy();
        expect(screen.getByRole('heading', { level: 2, name: 'Token Polls' })).toBeTruthy();
        expect(screen.getByRole('heading', {
            level: 2,
            name: 'Network Parameter Proposals',
        })).toBeTruthy();

        expect(client.read.mock.calls.filter(([endpoint]) => endpoint === 'governanceStats'))
            .toEqual([
                ['governanceStats', { COIN: 'TBTC' }],
                ['governanceStats', { COIN: 'TDOGE' }],
                ['governanceStats', { COIN: 'TLTC' }],
            ]);
        expect(client.read.mock.calls.filter(([endpoint]) => endpoint === 'polls')).toEqual([
            ['polls', { COIN: 'TDOGE' }, { query: { limit: 25 } }],
        ]);
        expect(client.read.mock.calls.filter(([endpoint]) => endpoint === 'governanceProposals'))
            .toEqual([
                ['governanceProposals', { COIN: 'TDOGE' }, { query: { limit: 25 } }],
            ]);
    });

    it('keeps both tables and hides the landing when current-chain stats reject', async () => {
        await renderPage(pageClient({ statsError: new Error('unavailable') }));

        expect(screen.getAllByRole('table')).toHaveLength(2);
        expect(screen.queryByText('Token polls by chain')).toBeNull();
        expect(screen.queryByText('Open polls')).toBeNull();
    });

    it('shows a proposal error without presenting it as a zero total', async () => {
        await renderPage(pageClient({ proposalsError: new Error('unavailable') }));

        const proposals = tile('Proposals');
        expect(within(proposals).getByText('Proposals could not be loaded.')).toBeTruthy();
        expect(within(proposals).queryByText('0')).toBeNull();
    });

    it('keeps null and explicitly counting stats out of numeric and empty states', async () => {
        const counting = {
            ...fixture,
            polls: null,
            ballots: null,
            latest: null,
            counting: ['polls', 'ballots', 'latest'],
        };
        await renderPage(pageClient({ stats: counting }));

        expect(within(tile('Token polls by chain')).getByRole('link', {
            name: 'Dogecoin counting',
        })).toBeTruthy();
        expectStillCounting(tile('Open polls'));
        expectStillCounting(tile('Ballots cast'));
        expectStillCounting(screen.getByRole('heading', {
            level: 3,
            name: 'Latest result',
        }).closest('section'));
        expectStillCounting(screen.getByRole('heading', {
            level: 3,
            name: 'How the latest poll played out',
        }).closest('section'));
        expect(screen.queryByLabelText('Governance counting status')).toBeNull();
        expect(screen.queryByText(/No poll has closed/)).toBeNull();
        expect(screen.queryByText(/The timeline appears once/)).toBeNull();
    });

    it('leaves the Mempool page on its source-stat layout', async () => {
        const client = pageClient();
        await renderPage(client, composedConfig('mempool'));

        expect(screen.getByRole('region', { name: 'Mempool statistics' })).toBeTruthy();
        expect(screen.queryByRole('heading', { level: 2, name: 'Polls and proposals' })).toBeNull();
    });
});
