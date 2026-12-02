// Copyright © 2025–2026 Dankest, LLC
// Based on XChain Platform by Dankest, LLC – https://dankest.llc
//
// SPDX-License-Identifier: AGPL-3.0-or-later
//
// This file is part of XChain Platform. Licensed under the GNU Affero
// General Public License v3.0 or later; see LICENSE.md. A commercial
// license (without AGPL source-disclosure terms) is available -
// contact legal@dankest.llc.

import { cleanup, render, screen } from '@testing-library/react';
import { afterEach, describe, expect, it } from 'vitest';
import { createApiClient } from '../../src/api/client.js';
import addressStyles from '../../src/pages/address/address.module.css';
import { loadTransaction } from '../../src/pages/tx/loadTransaction.js';
import { TransactionPage } from '../../src/pages/tx/TransactionPage.jsx';
import { confirmations, primaryAction } from '../../src/pages/tx/summary.js';
import actionRecord from '../fixtures/testnet/TBTC_api_action_566-2c40ed38f9ee.json';
import networkRecord from '../fixtures/testnet/TBTC_api_network-8f71a6037d55.json';
import transactionRecord from '../fixtures/testnet/TBTC_api_transaction_988a16dfdd6be0fa4ab2d3d186df8aba0ff6d7900ceff58e311e11de3cb-79adb3292edb.json';
import { scaleActions } from '../fixtures/scale.js';
import { createFetchCounter } from '../helpers/fetchCounter.js';

const COIN = 'TBTC';
const HASH = transactionRecord.body.tx_hash;
const NOW = Number(networkRecord.body.network.time);

function fixtureData(overrides = {}) {
    const tx = overrides.tx ?? structuredClone(transactionRecord.body);
    const network = overrides.network ?? structuredClone(networkRecord.body);
    const primary = overrides.primary ?? structuredClone(actionRecord.body);
    return {
        miss: false,
        tx,
        network,
        primary,
        confirmations: confirmations(network.network.block, tx.block_index),
    };
}

function renderedSentence(expected) {
    return screen.getByText((_, element) => (
        element?.tagName === 'P' && element.textContent === expected
    ));
}

function sentenceData(action, fields) {
    const primary = {
        action,
        action_index: '1',
        source: 'alice',
        status: 'valid',
        ...fields,
    };
    return fixtureData({
        primary,
        tx: {
            ...transactionRecord.body,
            source: 'alice',
            actions: [{ action, action_index: '1', status: 'valid', details: fields }],
        },
    });
}

afterEach(cleanup);

describe('TransactionPage', () => {
    it('uses the shared page container', () => {
        render(<TransactionPage coin={COIN} data={fixtureData()} now={NOW} />);

        expect(screen.getByRole('main').classList.contains(addressStyles.page)).toBe(true);
    });

    it('renders every card in decoded transaction design 1', () => {
        render(<TransactionPage coin={COIN} data={fixtureData()} now={NOW} />);

        expect(screen.getByRole('heading', { name: /^Transaction/ })).toBeTruthy();
        expect(screen.getByText(HASH)).toBeTruthy();
        expect(screen.getByText('575 confirmations')).toBeTruthy();
        expect(screen.getByRole('heading', { name: 'Overview' })).toBeTruthy();
        expect(screen.getByRole('heading', { name: 'Technical data' })).toBeTruthy();
        expect(screen.getByRole('heading', { name: 'Actions' })).toBeTruthy();
        expect(screen.getByText('Transaction hash')).toBeTruthy();
        expect(screen.getByText('Gas used')).toBeTruthy();
        expect(screen.getByText('Fee Source')).toBeTruthy();
        expect(screen.getByText('Fee Version')).toBeTruthy();
        expect(screen.getByRole('columnheader', { name: 'Index' })).toBeTruthy();
        expect(screen.getByRole('columnheader', { name: 'Action' })).toBeTruthy();
        expect(screen.getByRole('columnheader', { name: 'Detail' })).toBeTruthy();
        expect(screen.getByRole('columnheader', { name: 'Status' })).toBeTruthy();
        expect(screen.getByText(/Emitted by EXECUTE #566\.$/)).toBeTruthy();
        expect(renderedSentence(
            'tb1ql6…e38nnl called withdraw on '
            + 'QAEdge 1.0.0, which sent 5 DOGE.BRIDGEQA to '
            + 'tb1ql6…e38nnl',
        )).toBeTruthy();
    });

    it.each([
        [
            'EXECUTE',
            {
                caller: 'alice',
                method_name: 'swap',
                contract_meta_name: 'Vault',
                contract_meta_version: '2.1',
                sends: [{ amount: '1', tick: 'BTC', destination: 'bob' }],
            },
            'alice called swap on Vault 2.1, which sent 1 BTC to bob',
        ],
        [
            'SEND',
            { amount: '4.5', tick: 'BTC', destination: 'bob' },
            'alice sent 4.5 BTC to bob',
        ],
        ['MINT', { amount: '10', tick: 'TOKEN' }, 'alice minted 10 TOKEN'],
        ['DESTROY', {}, 'alice made a DESTROY action'],
    ])('renders the %s summary sentence', (action, fields, expected) => {
        render(<TransactionPage coin={COIN} data={sentenceData(action, fields)} now={NOW} />);

        expect(renderedSentence(expected)).toBeTruthy();
    });

    it.each([
        [164310, 163736, 575],
        [100, 100, 1],
        [100, 101, 0],
        [100, 0, 0],
        [100, '', 0],
        [100, 'not-a-height', 0],
    ])('counts tip %s and block %s as %s confirmations', (tip, block, expected) => {
        expect(confirmations(tip, block)).toBe(expected);
    });

    it('selects the lowest EXECUTE index independently of response order', () => {
        const actions = [
            { action: 'EXECUTE', action_index: '9' },
            { action: 'SEND', action_index: '1' },
            { action: 'EXECUTE', action_index: '3' },
        ];

        expect(primaryAction(actions)).toBe(actions[2]);
    });
});

describe('loadTransaction request scale', () => {
    it('starts the primary action read before the network read settles', async () => {
        const transaction = Promise.withResolvers();
        const network = Promise.withResolvers();
        const reads = [];
        const client = {
            read(name, params) {
                reads.push({ name, params });
                if (name === 'transaction') return transaction.promise;
                if (name === 'action') return Promise.resolve(structuredClone(actionRecord.body));
                throw new Error(`Unexpected read: ${name}`);
            },
            readNetwork(coin) {
                reads.push({ name: 'network', params: { COIN: coin } });
                return network.promise;
            },
        };

        const loading = loadTransaction(client, COIN, HASH);
        expect(reads).toEqual([
            { name: 'transaction', params: { COIN, HASH } },
            { name: 'network', params: { COIN } },
        ]);

        try {
            transaction.resolve(structuredClone(transactionRecord.body));
            await Promise.resolve();
            await Promise.resolve();

            expect(reads).toEqual([
                { name: 'transaction', params: { COIN, HASH } },
                { name: 'network', params: { COIN } },
                { name: 'action', params: { COIN, INDEX: actionRecord.body.action_index } },
            ]);
        } finally {
            network.resolve(structuredClone(networkRecord.body));
        }

        const result = await loading;
        expect(result.primary.action_index).toBe(actionRecord.body.action_index);
    });

    it.each([2, 20])('reads exactly one primary action for %s actions', async (actionCount) => {
        const tx = scaleActions(transactionRecord.body, actionCount);
        const counter = createFetchCounter((url) => {
            if (url === transactionRecord.url) return { body: tx };
            if (url === networkRecord.url) return { body: networkRecord.body };
            if (url === actionRecord.url) return { body: actionRecord.body };
            return null;
        });
        const client = createApiClient({ fetch: counter.fetch, sleep: async () => {} });

        const result = await loadTransaction(client, COIN, HASH);
        const actionReads = counter.urls().filter((url) => url.startsWith(`/${COIN}/api/action/`));

        expect(result.confirmations).toBe(575);
        expect(counter.urls()).toEqual([
            transactionRecord.url,
            networkRecord.url,
            actionRecord.url,
        ]);
        expect(actionReads).toEqual([actionRecord.url]);
    });

    it('uses the route coin for the selected primary action read', async () => {
        const tx = {
            ...structuredClone(transactionRecord.body),
            actions: [
                { action: 'EXECUTE', action_index: '9' },
                { action: 'SEND', action_index: '1' },
                { action: 'EXECUTE', action_index: '3' },
            ],
        };
        const actionUrl = `/${COIN}/api/action/3`;
        const counter = createFetchCounter((url) => {
            if (url === transactionRecord.url) return { body: tx };
            if (url === networkRecord.url) return { body: networkRecord.body };
            if (url === actionUrl) return { body: { ...actionRecord.body, action_index: '3' } };
            return null;
        });
        const client = createApiClient({ fetch: counter.fetch, sleep: async () => {} });

        const result = await loadTransaction(client, COIN, HASH);

        expect(result.primary.action_index).toBe('3');
        expect(counter.urls()).toEqual([
            transactionRecord.url,
            networkRecord.url,
            actionUrl,
        ]);
        expect(counter.urls().every((url) => url.startsWith(`/${COIN}/api/`))).toBe(true);
    });
});
