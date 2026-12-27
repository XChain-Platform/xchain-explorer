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
const TRANSACTION_URL = `/TBTC/api/transaction/${HASH}/tx_hash?include=primary_action&view=summary`;
const LEGACY_TRANSACTION_URL = `/TBTC/api/transaction/${HASH}/tx_hash?include=primary_action`;
const NETWORK_URL = '/TBTC/api/network';
const STATE_URL = `/TBTC/api/tx_state/${HASH}?view=summary&limit=10`;
const ACTION_URL = '/TBTC/api/action/566?view=summary';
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
    it('falls back when a server does not expose the compact transaction form', async () => {
        const tx = { ...TRANSACTION, primary_action: ACTION, tx_data: 'legacy payload' };
        const { client, counter } = setup((url) => {
            if (url === TRANSACTION_URL) return { status: 404, body: { error: 'not found' } };
            if (url === LEGACY_TRANSACTION_URL) return { body: tx };
            if (url === NETWORK_URL) return { body: NETWORK };
            return null;
        });

        await expect(loadTransaction(client, 'TBTC', HASH)).resolves.toMatchObject({ tx });
        expect(counter.urls()).toEqual([TRANSACTION_URL, NETWORK_URL, LEGACY_TRANSACTION_URL]);
    });

    it('asks tx_state for a compact first recipient page', async () => {
        const state = {
            compact: true,
            tx_hash: HASH,
            state: 'unconfirmed',
            pending: { credits: [{ address: 'recipient', tick: 'TOK', amount: '1' }], debits: [] },
            pending_counts: { credits: 4310, debits: 4310 },
        };
        const { client, counter } = setup((url) => {
            if (url === TRANSACTION_URL) return { status: 404, body: { error: 'not found' } };
            if (url === LEGACY_TRANSACTION_URL) return { status: 404, body: { error: 'not found' } };
            if (url === STATE_URL) return { body: state };
            if (url === NETWORK_URL) return { body: NETWORK };
            return null;
        });

        await expect(loadTransaction(client, 'TBTC', HASH)).resolves.toMatchObject({
            state: 'unconfirmed', lifecycle: state,
        });
        expect(counter.urls()).toEqual([
            TRANSACTION_URL, NETWORK_URL, LEGACY_TRANSACTION_URL, STATE_URL,
        ]);
    });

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

    it.each([
        ['the live 200 pending body', { body: {
            pending: true,
            tx_hash: HASH,
            source: 'pending-sender',
            tx_index: null,
            block_index: null,
            timestamp: 1_800_000_000,
            tx_data: 'SEND|0|XCHAIN|5|recipient',
            actions: [{ action_index: null, action: 'SEND' }],
        } }],
        ['a 404', { status: 404, body: { error: 'not found' } }],
    ])('loads complete waiting details after %s', async (label, transactionReply) => {
        const pending = {
            tx_hash: HASH,
            state: 'unconfirmed',
            block_index: null,
            block_time: null,
            source: 'pending-sender',
            action: 'SEND',
            action_index: null,
            data: 'SEND|0|XCHAIN|5|recipient',
            first_seen: 1_800_000_000,
            pending: {
                credits: [{ address: 'recipient', tick: 'XCHAIN', amount: '5' }],
                debits: [{ address: 'pending-sender', tick: 'XCHAIN', amount: '5' }],
            },
            indexer: { last_block: '100', decoder_tip: '100', state: 'caught_up', wait_clears_at: null },
        };
        const { client, counter } = setup((url) => {
            if (url === TRANSACTION_URL) return transactionReply;
            if (url === STATE_URL) return { body: pending };
            if (url === NETWORK_URL) return { body: NETWORK };
            return null;
        });

        await expect(loadTransaction(client, 'TBTC', HASH)).resolves.toMatchObject({
            miss: false,
            state: 'unconfirmed',
            lifecycle: {
                tx_hash: HASH,
                source: 'pending-sender',
                state: 'unconfirmed',
                action: 'SEND',
                pending: pending.pending,
            },
        });
        expect(counter.urls()).toEqual([
            TRANSACTION_URL,
            NETWORK_URL,
            ...(transactionReply.status === 404 ? [LEGACY_TRANSACTION_URL] : []),
            STATE_URL,
        ]);
        expect(counter.urls()).not.toContain('/TBTC/api/action/null');
    });

    it('keeps every action kind from a waiting transaction', async () => {
        const pending = {
            pending: true,
            tx_hash: HASH,
            source: 'pending-sender',
            actions: [
                { action_index: null, action: 'SEND' },
                { action_index: null, action: 'MESSAGE' },
            ],
        };
        const { client } = setup((url) => {
            if (url === TRANSACTION_URL) return { body: pending };
            if (url === STATE_URL) return { body: { ...pending, state: 'unconfirmed', action: 'SEND' } };
            return { body: NETWORK };
        });

        await expect(loadTransaction(client, 'TBTC', HASH)).resolves.toMatchObject({
            lifecycle: { action: 'SEND' },
        });
    });

    it('never requests an action when a transaction action has no index', async () => {
        const tx = {
            ...TRANSACTION,
            actions: [{ action_index: null, action: 'SEND' }],
        };
        const { client, counter } = setup((url) => (
            url === TRANSACTION_URL ? { body: tx } : { body: NETWORK }
        ));

        await expect(loadTransaction(client, 'TBTC', HASH)).resolves.toMatchObject({
            miss: false,
            tx,
            primary: tx.actions[0],
        });
        expect(counter.urls()).toEqual([TRANSACTION_URL, NETWORK_URL]);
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
        expect(counter.urls()).toEqual([
            TRANSACTION_URL, NETWORK_URL, LEGACY_TRANSACTION_URL, STATE_URL,
        ]);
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
        expect(counter.urls()).toEqual([
            TRANSACTION_URL, NETWORK_URL, LEGACY_TRANSACTION_URL, STATE_URL,
        ]);
    });

    it('consults tx_state after a retried 500 transaction response', async () => {
        const state = {
            tx_hash: HASH,
            state: 'confirmed_indexing',
            block_index: '981726',
            pending: { credits: [], debits: [] },
        };
        const { client, counter } = setup((url) => {
            if (url === TRANSACTION_URL) return { status: 500, body: { error: 'server error' } };
            if (url === STATE_URL) return { body: state };
            return { body: NETWORK };
        });

        await expect(loadTransaction(client, 'TBTC', HASH)).resolves.toMatchObject({
            miss: false,
            state: 'confirmed_indexing',
            lifecycle: state,
        });
        expect(counter.urls()).toEqual([
            TRANSACTION_URL,
            NETWORK_URL,
            TRANSACTION_URL,
            STATE_URL,
        ]);
    });
});
