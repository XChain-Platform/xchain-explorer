/*********************************************************************
 *
 * Copyright © 2025–2026 Dankest, LLC
 * Based on XChain Platform by Dankest, LLC – https://dankest.llc
 *
 * SPDX-License-Identifier: AGPL-3.0-or-later
 *
 * This file is part of XChain Platform. Licensed under the GNU Affero
 * General Public License v3.0 or later; see LICENSE.md. A commercial
 * license (without AGPL source-disclosure terms) is available -
 * contact legal@dankest.llc.
 *
 ********************************************************************/

import { describe, expect, it, vi } from 'vitest';

import { loadMultiChainPage } from '../../src/lists/multiChain.js';

function send(actionIndex, timestamp, recipients) {
    return {
        actionIndex,
        rows: Array.from({ length: recipients }, (_, recipient) => ({
            action_index: actionIndex,
            destination: `recipient-${actionIndex}-${recipient}`,
            timestamp,
        })),
    };
}

const fixtures = {
    TBTC: [send(7, 30, 12), send(6, 10, 1)],
    TDOGE: [send(7, 20, 2)],
};

function sendsClient() {
    const reads = [];
    return {
        reads,
        client: {
            read: async (resource, { COIN }, { query }) => {
                reads.push({ coin: COIN, query, resource });
                const actions = fixtures[COIN];
                return {
                    data: actions.slice(0, query.limit).flatMap(({ rows }) => rows),
                    total: actions.length,
                };
            },
        },
    };
}

function groupingMap() {
    return vi.fn((rows) => Array.from(
        Map.groupBy(rows, ({ action_index: actionIndex }) => actionIndex),
        ([actionIndex, sends]) => ({
            action_index: actionIndex,
            coin: sends[0].coin,
            recipients: sends.map(({ destination }) => destination),
            timestamp: sends[0].timestamp,
        }),
    ));
}

function summarized(rows) {
    return rows.map(({ action_index: actionIndex, coin, recipients, timestamp }) => ({
        actionIndex,
        coin,
        recipients: recipients.length,
        timestamp,
    }));
}

describe('loadMultiChainPage mapRows', () => {
    it('maps each position before merging and slicing the default path', async () => {
        const { client, reads } = sendsClient();
        const mapRows = groupingMap();

        const result = await loadMultiChainPage(
            client,
            ['TBTC', 'TDOGE'],
            'sends',
            1,
            10,
            undefined,
            mapRows,
        );

        expect(summarized(result.rows)).toEqual([
            { actionIndex: 7, coin: 'TBTC', recipients: 12, timestamp: 30 },
            { actionIndex: 7, coin: 'TDOGE', recipients: 2, timestamp: 20 },
            { actionIndex: 6, coin: 'TBTC', recipients: 1, timestamp: 10 },
        ]);
        expect(result).toMatchObject({ pages: 1, total: 3 });
        expect(mapRows).toHaveBeenCalledTimes(3);
        expect(mapRows.mock.calls.map(([rows]) => ({
            coins: [...new Set(rows.map(({ coin }) => coin))],
            rows: rows.length,
        }))).toEqual([
            { coins: ['TBTC'], rows: 12 },
            { coins: ['TBTC'], rows: 1 },
            { coins: ['TDOGE'], rows: 2 },
        ]);
        expect(reads).toEqual([
            { coin: 'TBTC', query: { limit: 10 }, resource: 'sends' },
            { coin: 'TDOGE', query: { limit: 10 }, resource: 'sends' },
        ]);
    });

    it('maps each position on the sortField path', async () => {
        const { client } = sendsClient();
        const mapRows = groupingMap();

        const result = await loadMultiChainPage(
            client,
            ['TBTC', 'TDOGE'],
            'sends',
            1,
            10,
            'timestamp',
            mapRows,
        );

        expect(summarized(result.rows)).toEqual([
            { actionIndex: 7, coin: 'TBTC', recipients: 12, timestamp: 30 },
            { actionIndex: 7, coin: 'TDOGE', recipients: 2, timestamp: 20 },
            { actionIndex: 6, coin: 'TBTC', recipients: 1, timestamp: 10 },
        ]);
        expect(mapRows).toHaveBeenCalledTimes(3);
    });

    it('shows every leg of each position when mapRows is omitted', async () => {
        const { client } = sendsClient();

        const result = await loadMultiChainPage(
            client,
            ['TBTC', 'TDOGE'],
            'sends',
            1,
            10,
        );

        expect(result.rows).toEqual([
            ...fixtures.TBTC[0].rows.map((row) => ({ ...row, coin: 'TBTC' })),
            ...fixtures.TDOGE[0].rows.map((row) => ({ ...row, coin: 'TDOGE' })),
            ...fixtures.TBTC[1].rows.map((row) => ({ ...row, coin: 'TBTC' })),
        ]);
    });
});
