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
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { ExecutionTiles } from '../../../src/pages/executions/ExecutionTiles.jsx';
import { EXPLORER_ICONS } from '../../../src/style-guide/sections/IconsSection.jsx';

const NOW = new Date('2026-12-05T12:00:00Z');
const TEN_DAYS_AGO = Math.floor(NOW.getTime() / 1000) - (10 * 24 * 60 * 60);

const CHAINS = [
    { coin: 'TBTC', label: 'Bitcoin', total: 103 },
    { coin: 'TLTC', label: 'Litecoin', total: 7 },
    { coin: 'TDOGE', label: 'Dogecoin', total: 75 },
];

const STATUS = {
    total: 75,
    valid: 60,
    rate: 80,
    segments: [
        { key: 'valid', label: 'Valid', value: 60, color: 'var(--xc-success)' },
        { key: 'reverted', label: 'Reverted', value: 6, color: 'var(--xc-warning)' },
        { key: 'invalid', label: 'Invalid', value: 6, color: 'var(--xc-danger-fg)' },
        { key: 'failed', label: 'Failed', value: 2, color: 'var(--xc-danger)' },
        { key: 'out', label: 'Out of resource', value: 1, color: 'var(--xc-info)' },
        { key: 'other', label: 'Other', value: 0, color: 'var(--xc-text-muted)' },
    ],
};

const GAS = {
    total: '3395744',
    largest: {
        gasUsed: '1000000',
        method: 'spin',
        contractIndex: 6441,
        contractName: 'QAEdge',
        coin: 'TDOGE',
        chainLabel: 'Dogecoin',
    },
    callers: 7,
};

const PROPS = {
    network: 'testnet',
    coin: 'TDOGE',
    chains: CHAINS,
    total: { value: 75, networkTotal: 185, networkLabel: 'testnet' },
    recent: { h24: 0, d30: 6, newestTime: TEN_DAYS_AGO },
    status: STATUS,
    gas: GAS,
};

beforeEach(() => {
    vi.useFakeTimers();
    vi.setSystemTime(NOW);
    localStorage.clear();
});

afterEach(() => {
    cleanup();
    vi.useRealTimers();
});

const gasLine = () => screen.getByText(/^largest 1,000,000/).textContent;

describe('ExecutionTiles', () => {
    it('catalogs every Lucide icon used by the tiles', () => {
        const tileIconNames = new Set(['Activity', 'CircleCheck', 'FileCode2', 'Fuel']);
        const catalogedTileIcons = EXPLORER_ICONS
            .map(([name]) => name)
            .filter((name) => tileIconNames.has(name));

        expect(catalogedTileIcons).toEqual(['Activity', 'CircleCheck', 'FileCode2', 'Fuel']);
    });

    it('renders the four chain-view tiles, chain split, and windows in order', () => {
        const view = render(<ExecutionTiles {...PROPS} />);
        const grid = view.getByRole('region', { name: 'Execution statistics' });

        expect([...grid.children].map((tile) => (
            within(tile).getByText(/^(Executions|Last 24 hours|Success rate|Gas used)$/).textContent
        ))).toEqual(['Executions', 'Last 24 hours', 'Success rate', 'Gas used']);
        expect(grid.children[0].children[1].textContent).toBe('75');
        expect(screen.getByText('185 across testnet')).toBeTruthy();
        expect(screen.getByRole('group', { name: 'Bitcoin 103' })).toBeTruthy();
        expect(screen.getByRole('group', { name: 'Litecoin 7' })).toBeTruthy();
        expect(screen.getByRole('group', { name: 'Dogecoin 75' })).toBeTruthy();
        expect(screen.getAllByText('all time')).toHaveLength(3);
        expect(screen.getByText('last 24 hours')).toBeTruthy();
        expect(screen.queryByText(/needs new endpoint/i)).toBeNull();
    });

    it('renders the network total wording and skips null chain totals', () => {
        render(<ExecutionTiles
            {...PROPS}
            coin={null}
            chains={[CHAINS[0], { ...CHAINS[1], total: null }, CHAINS[2]]}
            total={{ value: 185, networkTotal: 185, networkLabel: 'testnet' }}
        />);

        expect(screen.getByText('185')).toBeTruthy();
        expect(screen.getByText('across testnet')).toBeTruthy();
        expect(screen.queryByRole('group', { name: 'Litecoin 7' })).toBeNull();
        expect(screen.getByRole('group', { name: 'Bitcoin 103' })).toBeTruthy();
        expect(screen.getByRole('group', { name: 'Dogecoin 75' })).toBeTruthy();
    });

    it('renders recent execution wording and the empty recent state', () => {
        const view = render(<ExecutionTiles {...PROPS} />);

        expect(screen.getByText('newest 10 days ago; 6 in the last 30 days')).toBeTruthy();
        view.rerender(<ExecutionTiles
            {...PROPS}
            recent={{ h24: 1, d30: 1, newestTime: null }}
        />);
        expect(screen.getByText('No executions yet')).toBeTruthy();
        expect(screen.getByText('call')).toBeTruthy();
    });

    it('renders the success rate and only non-zero outcome legend entries', () => {
        render(<ExecutionTiles {...PROPS} />);

        expect(screen.getByText('80%')).toBeTruthy();
        expect(screen.getByText('60 of 75 valid')).toBeTruthy();
        const legend = screen.getByRole('list', { name: 'Executions by outcome legend' });
        expect(within(legend).getAllByRole('listitem')).toHaveLength(5);
        expect(within(legend).getByText('Valid')).toBeTruthy();
        expect(within(legend).getByText('Reverted')).toBeTruthy();
        expect(within(legend).queryByText('Other')).toBeNull();
    });

    it('renders gas totals exactly, gas details, and singular callers', () => {
        const view = render(<ExecutionTiles {...PROPS} />);

        expect(screen.getByText('3,395,744')).toBeTruthy();
        expect(gasLine()).toContain('largest 1,000,000 (spin on QAEdge); 7 distinct callers');
        expect(screen.getByRole('link', { name: 'QAEdge' }).getAttribute('href')).toBe('/TDOGE/contract/6441');
        view.rerender(<ExecutionTiles
            {...PROPS}
            gas={{ total: '9007199254740993', largest: null, callers: 1 }}
        />);
        expect(screen.getByText('9,007,199,254,740,993')).toBeTruthy();
        expect(screen.getByText('1 distinct caller')).toBeTruthy();
    });

    it('adds the largest contract chain only on the network view', () => {
        const view = render(<ExecutionTiles {...PROPS} coin={null} />);

        expect(gasLine()).toContain('largest 1,000,000 (spin on QAEdge, Dogecoin); 7 distinct callers');
        view.rerender(<ExecutionTiles
            {...PROPS}
            gas={{
                ...GAS,
                largest: { ...GAS.largest, method: null, contractName: null },
            }}
        />);
        expect(gasLine()).toContain('largest 1,000,000 (contract 6,441); 7 distinct callers');
    });

    it('renders unavailable text for every null section', () => {
        render(<ExecutionTiles
            {...PROPS}
            total={null}
            recent={null}
            status={null}
            gas={null}
        />);

        expect(screen.getAllByText('–')).toHaveLength(4);
        expect(screen.getAllByText('Unavailable right now')).toHaveLength(4);
    });

    it('renders the zero-status empty state without a segment legend', () => {
        render(<ExecutionTiles
            {...PROPS}
            status={{ ...STATUS, total: 0, valid: 0, rate: null }}
        />);

        expect(screen.getByText('No executions yet')).toBeTruthy();
        expect(screen.queryByRole('list', { name: 'Executions by outcome legend' })).toBeNull();
    });
});
