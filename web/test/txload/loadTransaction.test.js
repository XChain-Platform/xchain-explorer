// Copyright © 2025–2026 Dankest, LLC
// Based on XChain Platform by Dankest, LLC – https://dankest.llc
//
// SPDX-License-Identifier: AGPL-3.0-or-later
//
// This file is part of XChain Platform. Licensed under the GNU Affero
// General Public License v3.0 or later; see LICENSE.md. A commercial
// license (without AGPL source-disclosure terms) is available -
// contact legal@dankest.llc.

import { describe, expect, it } from 'vitest';

import { createApiClient } from '../../src/api/client.js';
import { loadTransaction } from '../../src/pages/tx/loadTransaction.js';
import { scaleActions } from '../fixtures/scale.js';
import { createFetchCounter } from '../helpers/fetchCounter.js';
import { checkPageLoad } from '../helpers/loadCheck.js';

const HASH = '988a16dfdd6be0fa4ab2d3d186df8aba0ff6d7900ceff58e311e11de3cb099a9';
const TRANSACTION_URL = `/TBTC/api/transaction/${HASH}/tx_hash?include=primary_action`;
const NETWORK_URL = '/TBTC/api/network';
const STATE_URL = `/TBTC/api/tx_state/${HASH}`;
const ACTION_URL = '/TBTC/api/action/566';
const TRANSACTION = {
    block_index: '163736',
    actions: [
        { action: 'SEND', action_index: '567' },
        { action: 'EXECUTE', action_index: '566' },
    ],
};
const NETWORK = { network: { block: '163740' } };
const ACTION = { action: 'EXECUTE', action_index: '566' };

function setup(respond) {
    const counter = createFetchCounter(respond);
    const client = createApiClient({ fetch: counter.fetch, sleep: async () => {} });
    return { client, counter };
}

function successfulLoad(actionCount, embedded = true) {
    const base = scaleActions(TRANSACTION, actionCount);
    const tx = embedded ? { ...base, primary_action: ACTION } : base;
    const { client, counter } = setup((url) => {
        if (url === TRANSACTION_URL) return { body: tx };
        if (url === NETWORK_URL) return { body: NETWORK };
        if (url === ACTION_URL) return { body: ACTION };
        return null;
    });

    return loadTransaction(client, 'TBTC', HASH).then((result) => ({ counter, result, tx }));
}

describe('loadTransaction', () => {
    it('uses one transaction data call when the primary action is embedded', async () => {
        const small = await successfulLoad(2);
        const large = await successfulLoad(20);

        for (const load of [small, large]) {
            expect(load.counter.urls()).toEqual([TRANSACTION_URL, NETWORK_URL]);
            expect(load.result).toEqual({
                miss: false,
                tx: load.tx,
                network: NETWORK,
                primary: ACTION,
                confirmations: 5,
            });
        }
        expect(checkPageLoad({
            page: 'transaction',
            expected: 2,
            small: small.counter.urls(),
            large: large.counter.urls(),
        })).toEqual([]);
    });

    it('falls back to two transaction data calls when the field is absent', async () => {
        const load = await successfulLoad(2, false);
        const dataCalls = load.counter.urls().filter((url) => url !== NETWORK_URL);

        expect(dataCalls).toEqual([TRANSACTION_URL, ACTION_URL]);
        expect(load.result.primary).toEqual(ACTION);
    });

    it('returns a miss for an empty action list without reading an action', async () => {
        const { client, counter } = setup((url) => (
            url === TRANSACTION_URL
                ? { body: { ...TRANSACTION, actions: [] } }
                : { body: NETWORK }
        ));

        await expect(loadTransaction(client, 'TBTC', HASH)).resolves.toEqual({ miss: true });
        expect(counter.urls()).toEqual([TRANSACTION_URL, NETWORK_URL, STATE_URL]);
    });

    it('returns a miss for a 404 without reading an action', async () => {
        const { client, counter } = setup((url) => (
            url === TRANSACTION_URL
                ? { status: 404, body: { error: 'not found' } }
                : { body: NETWORK }
        ));

        await expect(loadTransaction(client, 'TBTC', HASH)).resolves.toEqual({ miss: true });
        expect(counter.urls()).toEqual([TRANSACTION_URL, NETWORK_URL, STATE_URL]);
    });

    it.each([1, 50])('uses three fixed reads for %i pending legs', async (rowCount) => {
        const state = {
            tx_hash: HASH,
            state: 'confirmed_indexing',
            pending: {
                credits: Array.from({ length: rowCount }, (_, index) => ({
                    address: `destination-${index}`,
                    tick: 'XCHAIN',
                    amount: '1',
                })),
                debits: [],
            },
        };
        const { client, counter } = setup((url) => {
            if (url === TRANSACTION_URL) return { status: 404, body: { error: 'not found' } };
            if (url === STATE_URL) return { body: state };
            return { body: NETWORK };
        });

        await expect(loadTransaction(client, 'TBTC', HASH)).resolves.toMatchObject({
            miss: false,
            state: 'confirmed_indexing',
            lifecycle: state,
        });
        expect(counter.urls()).toEqual([TRANSACTION_URL, NETWORK_URL, STATE_URL]);
    });

    it('rejects after retrying a 500 transaction response once', async () => {
        const { client, counter } = setup((url) => (
            url === TRANSACTION_URL
                ? { status: 500, body: { error: 'server error' } }
                : { body: NETWORK }
        ));

        await expect(loadTransaction(client, 'TBTC', HASH)).rejects.toMatchObject({ status: 500 });
        expect(counter.urls()).toEqual([TRANSACTION_URL, NETWORK_URL, TRANSACTION_URL]);
    });
});
