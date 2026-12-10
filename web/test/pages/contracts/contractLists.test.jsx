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
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

import {
    MostUsedCard,
    NewlyDeployedCard,
    PopularTemplatesCard,
} from '../../../src/pages/contracts/ContractLists.jsx';
import { loadContractStats } from '../../../src/pages/contracts/loadContractStats.js';
import { contractStatsBody } from '../../fixtures/contractStats.js';

const COINS = ['TBTC', 'TLTC', 'TDOGE'];
const TIP_TIME = 1764900000;

async function stats(coin = null) {
    const bodies = new Map(COINS.map((chainCoin) => [
        chainCoin,
        contractStatsBody(chainCoin),
    ]));
    return loadContractStats({
        network: 'testnet',
        coin,
        readStats: (chainCoin) => bodies.get(chainCoin),
    });
}

function Cards({ data }) {
    return (
        <>
            <NewlyDeployedCard data={data} />
            <MostUsedCard data={data} />
            <PopularTemplatesCard data={data} />
        </>
    );
}

function cardFor(view, title) {
    return view.getByRole('heading', { level: 3, name: title }).closest('section');
}

beforeEach(() => {
    vi.useFakeTimers();
    vi.setSystemTime(new Date(TIP_TIME * 1000));
});

afterEach(() => {
    cleanup();
    vi.useRealTimers();
    localStorage.clear();
});

describe('contract list cards', () => {
    it('renders the TDOGE headings, windows, and five newest contracts in order', async () => {
        const view = render(<Cards data={await stats('TDOGE')} />);

        expect(view.getAllByRole('heading', { level: 3 }).map((heading) => heading.textContent))
            .toEqual(['Newly deployed', 'Most used', 'Popular templates']);
        expect(within(cardFor(view, 'Newly deployed')).getByText('latest 5, all time')).toBeTruthy();
        expect(within(cardFor(view, 'Most used')).getByText('all time')).toBeTruthy();
        expect(within(cardFor(view, 'Popular templates')).getByText('all time')).toBeTruthy();

        const newest = within(cardFor(view, 'Newly deployed'))
            .getByRole('list', { name: 'Newly deployed contracts' });
        const newestRows = within(newest).getAllByRole('listitem');
        expect(newestRows).toHaveLength(5);
        expect(newestRows.map((row) => within(row).getAllByRole('link')[0].textContent))
            .toEqual(['QAEdge', 'Race Night MVP', 'Race Night MVP', 'PointsVault', 'RoyaltyGuard']);

        const first = newestRows[0];
        expect(within(first).getByText('v1.0.0')).toBeTruthy();
        expect(first.textContent).toContain('block 68,077,502 by');
        const deployer = within(first).getByRole('link', { name: 'ndNNBS…RacsnH' });
        expect(deployer.getAttribute('href'))
            .toBe('/TDOGE/address/ndNNBSVgGU4kq2Wm8YtXbz5PcV7nLRacsnH');
        expect(within(first).getByText('17 days ago')).toBeTruthy();
        expect(within(first).getByRole('link', { name: 'QAEdge' }).getAttribute('href'))
            .toBe('/TDOGE/contract/6441');
    });

    it('renders TDOGE usage details, bars, and the recent-call note', async () => {
        const view = render(<MostUsedCard data={await stats('TDOGE')} />);
        const card = cardFor(view, 'Most used');
        const list = within(card).getByRole('list', { name: 'Most called contracts' });
        const usedRows = within(list).getAllByRole('listitem');

        expect(within(usedRows[0]).getByRole('link', { name: 'Race Night MVP' })).toBeTruthy();
        expect(usedRows[0].textContent)
            .toContain('#5,462 · 1 caller · last call 51 days ago');
        expect(within(usedRows[0]).getByText('9 calls')).toBeTruthy();
        expect(usedRows[3].textContent).toContain('2 callers');
        expect(within(card).getByText('Last 30 days: only QAEdge was called (6 calls).'))
            .toBeTruthy();

        const fills = card.querySelectorAll('[class*="usageFill"]');
        expect(fills).toHaveLength(5);
        expect(fills[0].style.width).toBe('100%');
        expect(fills[0].parentElement.getAttribute('aria-hidden')).toBe('true');
    });

    it('renders TDOGE templates in order with cooldown text and proportional bars', async () => {
        const view = render(<PopularTemplatesCard data={await stats('TDOGE')} />);
        const card = cardFor(view, 'Popular templates');
        const list = within(card).getByRole('list', { name: 'Code deployed more than once' });
        const templateRows = within(list).getAllByRole('listitem');

        expect(templateRows.map((row) => row.querySelector('[class*="primary"]').textContent))
            .toEqual(['Unnamed', 'Playground Log', 'PointsVault', 'XChain NFT Loan']);
        expect(templateRows[0].textContent)
            .toContain('code 54a066a1…6d597a · cooldown 6 blocks');
        expect(within(templateRows[0]).getByText('4 deploys')).toBeTruthy();

        const fills = card.querySelectorAll('[class*="usageFill"]');
        expect(fills[0].style.width).toBe('100%');
        expect(fills[1].style.width).toBe('75%');
    });

    it('adds chain badges to every network row and merges the leading rankings', async () => {
        const view = render(<Cards data={await stats()} />);
        const newest = cardFor(view, 'Newly deployed');
        const mostUsed = cardFor(view, 'Most used');
        const templates = cardFor(view, 'Popular templates');

        expect(newest.querySelectorAll('[class*="chainBadge"]')).toHaveLength(5);
        expect(mostUsed.querySelectorAll('[class*="chainBadge"]')).toHaveLength(5);
        expect(within(mostUsed).getAllByRole('listitem')[0].textContent)
            .toContain('Unnamed#215 · 7 callers · last call 3 days ago36 calls');

        const templateRows = within(templates).getAllByRole('listitem');
        expect(templateRows[0].textContent).toContain('Playground Log');
        expect(templateRows[0].textContent).toContain('5 deploys');
        expect(templateRows[0].querySelectorAll('[class*="chainBadge"]')).toHaveLength(2);
    });

    it('formats all recent-call note branches and singular labels', async () => {
        const noCalls = await stats('TDOGE');
        noCalls.view.recent_calls = { contracts: 0, calls: 0, top: null };
        const emptyNote = render(<MostUsedCard data={noCalls} />);
        expect(emptyNote.getByText('Last 30 days: no contract was called.')).toBeTruthy();
        emptyNote.unmount();

        const one = await stats('TDOGE');
        one.view.recent_calls = {
            contracts: 1,
            calls: 1,
            top: { contract_index: 9, name: null, calls: 1 },
        };
        one.view.most_used[0].calls = 1;
        one.view.most_used[0].callers = 1;
        const oneNote = render(<MostUsedCard data={one} />);
        expect(oneNote.getByText('Last 30 days: only contract #9 was called (1 call).'))
            .toBeTruthy();
        expect(oneNote.getByText('1 call')).toBeTruthy();
        expect(oneNote.getAllByText(/1 caller/).length).toBeGreaterThan(0);
        oneNote.unmount();

        const several = await stats('TDOGE');
        several.view.recent_calls = {
            contracts: 2,
            calls: 1,
            top: { contract_index: 9, name: 'Solo', calls: 1 },
        };
        const severalNote = render(<MostUsedCard data={several} />);
        expect(severalNote.getByText(
            'Last 30 days: 2 contracts were called (1 call), most often Solo (1 call).',
        )).toBeTruthy();
    });

    it('omits a missing last call and avoids doubling a version prefix', async () => {
        const data = await stats('TDOGE');
        data.view.most_used[0].last_time = null;
        data.view.newest[0].version = 'v2';
        const view = render(<Cards data={data} />);

        const firstUsed = within(cardFor(view, 'Most used')).getAllByRole('listitem')[0];
        expect(firstUsed.textContent).toContain('#5,462 · 1 caller');
        expect(firstUsed.textContent).not.toContain('last call');
        expect(view.getByText('v2')).toBeTruthy();
        expect(view.queryByText('vv2')).toBeNull();
    });

    it('renders all empty, loading, and unavailable-view states', async () => {
        const emptyData = await stats('TDOGE');
        emptyData.view.newest = [];
        emptyData.view.most_used = [];
        emptyData.view.templates = [];
        emptyData.view.recent_calls = { contracts: 0, calls: 0, top: null };
        const empty = render(<Cards data={emptyData} />);

        expect(empty.getByText('No contracts deployed yet.')).toBeTruthy();
        expect(empty.getByText('No contract has been called yet.')).toBeTruthy();
        expect(empty.getByText('No code has been deployed more than once yet.')).toBeTruthy();
        empty.unmount();

        const loading = render(<Cards data={null} />);
        expect(loading.getAllByText('Loading')).toHaveLength(3);
        expect(loading.getAllByText('Loading').every(
            (status) => status.getAttribute('aria-busy') === 'true',
        )).toBe(true);
        loading.unmount();

        const unavailable = render(<Cards data={{ coins: ['TDOGE'], view: null }} />);
        expect(unavailable.container.innerHTML).toBe('');
    });

    it('uses singular template labels and clamps a positive usage bar to two percent', async () => {
        const data = await stats('TDOGE');
        data.view.templates = [
            { ...data.view.templates[0], deploys: 100 },
            { ...data.view.templates[1], deploys: 1 },
        ];
        data.view.templates[1].cooldown_blocks = 1;
        const view = render(<PopularTemplatesCard data={data} />);
        const card = cardFor(view, 'Popular templates');

        expect(within(card).getByText('1 deploy')).toBeTruthy();
        expect(within(card).getByText(/cooldown 1 block/)).toBeTruthy();
        expect(card.querySelectorAll('[class*="usageFill"]')[1].style.width).toBe('2%');
    });
});
