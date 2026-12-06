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

import {
    ACTIVITY_CHAIN_COLORS,
    loadActionsLanding,
    mergeActionsLanding,
} from '../../../src/pages/actions/actionsLandingData.js';
import { activityStats } from '../../fixtures/activityStats.js';

const COINS = ['TBTC', 'TLTC', 'TDOGE'];

function stubClient(reject = {}) {
    return {
        readNetwork: vi.fn((coin) => {
            if (reject.network === coin) return Promise.reject(new Error('network unavailable'));
            return activityStats[coin].network;
        }),
        read: vi.fn((endpoint, { COIN }) => {
            if (reject[endpoint] === COIN) return Promise.reject(new Error(`${endpoint} unavailable`));
            return endpoint === 'actions' ? activityStats[COIN].actions : activityStats[COIN].stats;
        }),
    };
}

function fixtureReads(coins = COINS) {
    return coins.map((coin) => ({ coin, ...activityStats[coin] }));
}

describe('loadActionsLanding', () => {
    it('runs exactly three correctly shaped reads for one coin', async () => {
        const client = stubClient();

        await loadActionsLanding({ client, coins: ['TBTC'] });

        expect(client.readNetwork).toHaveBeenCalledOnce();
        expect(client.readNetwork).toHaveBeenCalledWith('TBTC');
        expect(client.read).toHaveBeenCalledTimes(2);
        expect(client.read).toHaveBeenNthCalledWith(
            1,
            'actions',
            { COIN: 'TBTC' },
            { query: { limit: 1 } },
        );
        expect(client.read).toHaveBeenNthCalledWith(2, 'activityStats', { COIN: 'TBTC' });
    });

    it('runs nine reads for three coins', async () => {
        const client = stubClient();

        await loadActionsLanding({ client, coins: COINS });

        expect(client.readNetwork).toHaveBeenCalledTimes(3);
        expect(client.read).toHaveBeenCalledTimes(6);
        for (const coin of COINS) {
            expect(client.readNetwork).toHaveBeenCalledWith(coin);
            expect(client.read).toHaveBeenCalledWith(
                'actions',
                { COIN: coin },
                { query: { limit: 1 } },
            );
            expect(client.read).toHaveBeenCalledWith('activityStats', { COIN: coin });
        }
    });

    it('settles a failed stats read without dropping other sections', async () => {
        const result = await loadActionsLanding({
            client: stubClient({ activityStats: 'TLTC' }),
            coins: COINS,
        });

        expect(result.unavailable).toEqual(['TLTC']);
        expect(result.total.value).toBe(7699);
        expect(result.latest).toMatchObject({ coin: 'TDOGE', action: 'PRICE' });
        expect(result.mempool).toEqual({
            pending: 10,
            chains: ['Bitcoin', 'Litecoin', 'Dogecoin'],
        });
        expect(result.records).toHaveLength(12);
        expect(result.recent).toEqual({ h24: 40, senders24: 5, d7: 215, d30: 937 });
    });
});

describe('mergeActionsLanding', () => {
    it('builds ordered series and sums totals and recent windows', () => {
        const result = mergeActionsLanding(COINS, fixtureReads());

        expect(result.series).toEqual([
            { key: 'TBTC', label: 'Bitcoin', color: ACTIVITY_CHAIN_COLORS.BTC },
            { key: 'TLTC', label: 'Litecoin', color: ACTIVITY_CHAIN_COLORS.LTC },
            { key: 'TDOGE', label: 'Dogecoin', color: ACTIVITY_CHAIN_COLORS.DOGE },
        ]);
        expect(result.total).toEqual({
            value: 7699,
            parts: [
                { coin: 'TBTC', label: 'Bitcoin', color: ACTIVITY_CHAIN_COLORS.BTC, value: 593 },
                { coin: 'TLTC', label: 'Litecoin', color: ACTIVITY_CHAIN_COLORS.LTC, value: 82 },
                { coin: 'TDOGE', label: 'Dogecoin', color: ACTIVITY_CHAIN_COLORS.DOGE, value: 7024 },
            ],
        });
        expect(result.recent).toEqual({ h24: 41, senders24: 6, d7: 233, d30: 1017 });
    });

    it('chooses the newest action by timestamp and then block number', () => {
        const reads = fixtureReads();
        reads[0].actions = {
            ...reads[0].actions,
            data: [{ ...reads[0].actions.data[0], timestamp: 1796428800, block_index: 6078124 }],
        };

        expect(mergeActionsLanding(COINS, reads).latest).toEqual({
            coin: 'TBTC',
            label: 'Bitcoin',
            action: 'SEND',
            timestamp: 1796428800,
            block: 6078124,
        });
        expect(mergeActionsLanding(COINS, fixtureReads()).latest.coin).toBe('TDOGE');
    });

    it('returns a null pending count when every answered chain reports null', () => {
        const reads = fixtureReads().map((read) => ({
            ...read,
            network: { ...read.network, network: { ...read.network.network, unconfirmed: null } },
        }));

        expect(mergeActionsLanding(COINS, reads).mempool).toEqual({
            pending: null,
            chains: ['Bitcoin', 'Litecoin', 'Dogecoin'],
        });
    });

    it('merges the action mix, keeps eight rows, and counts the remainder', () => {
        const { mix } = mergeActionsLanding(COINS, fixtureReads());

        expect(mix.rows).toHaveLength(8);
        expect(mix.more).toBe(3);
        expect(mix.rows[0]).toEqual({
            action: 'SEND',
            count: 520,
            parts: [
                { coin: 'TBTC', label: 'Bitcoin', color: ACTIVITY_CHAIN_COLORS.BTC, value: 90 },
                { coin: 'TLTC', label: 'Litecoin', color: ACTIVITY_CHAIN_COLORS.LTC, value: 30 },
                { coin: 'TDOGE', label: 'Dogecoin', color: ACTIVITY_CHAIN_COLORS.DOGE, value: 400 },
            ],
        });
        expect(mix.rows.map(({ count }) => count)).toEqual([520, 157, 88, 72, 56, 43, 30, 22]);
    });

    it('aligns chains with different tips by timestamp', () => {
        const { days } = mergeActionsLanding(['TLTC', 'TDOGE'], fixtureReads(['TLTC', 'TDOGE']));

        expect(days).toHaveLength(30);
        expect(days[0]).toMatchObject({ label: 'Nov 5', values: { TLTC: 2, TDOGE: 24 } });
        expect(days[28]).toMatchObject({ label: 'Dec 3', values: { TLTC: 22, TDOGE: 24 } });
        expect(days[29]).toMatchObject({ label: 'Dec 4', values: { TLTC: 0, TDOGE: 51 } });
    });

    it('labels, sorts, filters, and caps network record totals', () => {
        const { records } = mergeActionsLanding(COINS, fixtureReads());

        expect(records).toHaveLength(12);
        expect(records[0]).toEqual({ key: 'sends', label: 'Sends', count: 3600 });
        expect(records).toContainEqual({ key: 'anchor_actions', label: 'Anchors', count: 1800 });
        expect(records).toContainEqual({ key: 'order_matches', label: 'Order matches', count: 1020 });
        expect(records.map(({ key }) => key)).not.toContain('tokens');
        expect(records.map(({ key }) => key)).not.toContain('full_node_verifications');
        expect(records.map(({ key }) => key)).not.toContain('zero_rows');
        expect(records.map(({ key }) => key)).not.toContain('files');
    });

    it('writes the chart caption from the top type and busiest aligned day', () => {
        const result = mergeActionsLanding(COINS, fixtureReads());

        expect(result.caption).toBe(
            'SEND makes up 51 percent of the last 30 days; the busiest day was Dec 4 with 67 actions.',
        );
    });

    it('returns null for sections with no answered reads', () => {
        const result = mergeActionsLanding(['TBTC'], [{
            coin: 'TBTC',
            network: null,
            actions: null,
            stats: null,
        }]);

        expect(result).toMatchObject({
            unavailable: ['TBTC'],
            total: null,
            recent: null,
            latest: null,
            mempool: null,
            mix: null,
            days: null,
            records: null,
            caption: null,
        });
    });
});
