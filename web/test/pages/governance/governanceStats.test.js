// Copyright © 2025–2026 Dankest, LLC
// Based on XChain Platform by Dankest, LLC – https://dankest.llc
//
// SPDX-License-Identifier: AGPL-3.0-or-later
//
// This file is part of XChain Platform. Licensed under the GNU Affero
// General Public License v3.0 or later; see LICENSE.md. A commercial
// license (without AGPL source-disclosure terms) is available -
// contact legal@dankest.llc.

import { describe, expect, it, vi } from 'vitest';

import { loadGovernanceStats } from '../../../src/pages/governance/loadGovernanceStats.js';
import {
    chainItems,
    chainName,
    optionBars,
    outcomeText,
    proposalsUnit,
    resultFacts,
    resultNote,
    timelineRange,
} from '../../../src/pages/governance/governanceStats.js';
import fixture from './governanceStats.fixture.json';

const latest = fixture.latest;

describe('governance stats helpers', () => {
    it('names and orders chains for the split pills', () => {
        const items = chainItems('TDOGE', [
            { coin: 'TBTC', total: 0 },
            { coin: 'TDOGE', total: 2 },
            { coin: 'TLTC', total: 1 },
        ]);

        expect(items.map(({ coin }) => chainName(coin))).toEqual([
            'Dogecoin', 'Litecoin', 'Bitcoin',
        ]);
        expect(items).toEqual([
            { coin: 'TDOGE', value: 2, href: '/TDOGE/governance' },
            { coin: 'TLTC', value: 1, href: '/TLTC/governance' },
            { coin: 'TBTC', value: 0, href: '/TBTC/governance' },
        ]);
        expect(chainItems('TDOGE', [
            { coin: 'TDOGE', total: 2 },
            { coin: 'TLTC', total: null },
        ])[1].value).toBe('counting');
    });

    it('describes zero proposal totals only on non-main networks', () => {
        expect(proposalsUnit(0, 'testnet')).toBe('no testnet data');
        expect(proposalsUnit(0, 'regtest')).toBe('no regtest data');
        expect(proposalsUnit(0, 'mainnet')).toBeNull();
        expect(proposalsUnit(1, 'testnet')).toBeNull();
        expect(proposalsUnit(null, 'testnet')).toBeNull();
    });

    it('builds an option bar for every option', () => {
        expect(optionBars(latest)).toEqual([
            { index: 0, label: 'YES', weight: '198', voters: 1, percent: 99.5, winner: true },
            { index: 1, label: 'NO', weight: '1', voters: 1, percent: 0.5, winner: false },
        ]);
        expect(optionBars({ ...latest, results: [latest.results[0]], options: ['YES', 'NO'] })[1])
            .toMatchObject({ weight: '0', voters: 0 });
    });

    it('formats the result facts in display order', () => {
        expect(resultFacts(latest)).toEqual([
            { label: 'Total weight', value: '199' },
            { label: 'Voters', value: '2 (minimum 2, met)' },
            { label: 'Quorum', value: '0.1, met' },
            { label: 'Delegations on this token', value: '1' },
            { label: 'Closed at block', value: '68,025,863' },
        ]);
    });

    it('summarizes finalized and failed outcomes', () => {
        expect(outcomeText(latest)).toBe('Finalized: YES won 198 to 1');
        expect(outcomeText({ ...latest, winning_option: null })).toBe('Finalized: no winner');
        expect(outcomeText({ ...latest, poll_status: 'failed', fail_reason: 'quorum' }))
            .toBe('Failed: quorum not met');
        expect(outcomeText({ ...latest, poll_status: 'failed', fail_reason: 'min_voters' }))
            .toBe('Failed: too few voters');
        expect(outcomeText({ ...latest, poll_status: 'failed', fail_reason: 'both', decided_early: 1 }))
            .toBe('Failed: quorum and voter minimum not met (decided early)');
    });

    it('explains weight and winning-option delegations', () => {
        expect(resultNote(latest)).toBe(
            'Weight follows token balance. One vote delegation on this token points to the YES voter.',
        );
        expect(resultNote({ ...latest, timeline: latest.timeline.slice(0, 3) })).toBe(
            'Weight follows token balance. One vote delegation on this token.',
        );
        expect(timelineRange(latest)).toBe('blocks 68,025,718 to 68,025,863');
    });
});

describe('loadGovernanceStats', () => {
    it('reads every network coin once and resolves the current stats and chain totals', async () => {
        const bodies = {
            TBTC: { coin: 'TBTC', polls: { total: 0 } },
            TDOGE: fixture,
            TLTC: { coin: 'TLTC', polls: { total: 1 } },
        };
        const client = { read: vi.fn((_name, { COIN }) => Promise.resolve(bodies[COIN])) };

        await expect(loadGovernanceStats({ client, coin: 'TDOGE' })).resolves.toEqual({
            stats: fixture,
            chains: [
                { coin: 'TBTC', total: 0 },
                { coin: 'TDOGE', total: 2 },
                { coin: 'TLTC', total: 1 },
            ],
        });
        expect(client.read).toHaveBeenCalledTimes(3);
        expect(client.read.mock.calls).toEqual([
            ['governanceStats', { COIN: 'TBTC' }],
            ['governanceStats', { COIN: 'TDOGE' }],
            ['governanceStats', { COIN: 'TLTC' }],
        ]);
    });

    it('keeps another failed chain as an unknown total', async () => {
        const client = {
            read: vi.fn((_name, { COIN }) => {
                if (COIN === 'TBTC') return Promise.reject(new Error('other unavailable'));
                return Promise.resolve(COIN === 'TDOGE' ? fixture : { polls: null });
            }),
        };

        await expect(loadGovernanceStats({ client, coin: 'TDOGE', network: 'testnet' }))
            .resolves.toMatchObject({
                stats: fixture,
                chains: [
                    { coin: 'TBTC', total: null },
                    { coin: 'TDOGE', total: 2 },
                    { coin: 'TLTC', total: null },
                ],
            });
    });

    it('rejects with the current coin error after all reads settle', async () => {
        const currentError = new Error('current unavailable');
        const client = {
            read: vi.fn((_name, { COIN }) => (
                COIN === 'TDOGE' ? Promise.reject(currentError) : Promise.resolve({ polls: { total: 0 } })
            )),
        };

        await expect(loadGovernanceStats({ client, coin: 'TDOGE' })).rejects.toBe(currentError);
        expect(client.read).toHaveBeenCalledTimes(3);
    });
});
