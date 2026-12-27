// Copyright © 2025-2026 Dankest, LLC
// SPDX-License-Identifier: AGPL-3.0-or-later

import { cleanup, render, screen } from '@testing-library/react';
import { StrictMode } from 'react';
import { afterEach, describe, expect, it, vi } from 'vitest';

import { createApiClient } from '../../src/api/client.js';
import { TransactionPage } from '../../src/pages/tx/TransactionPage.jsx';
import { startTxData } from '../../src/shell/bootData/tx.js';
import actionRecord from '../fixtures/testnet/TBTC_api_action_566-2c40ed38f9ee.json';
import networkRecord from '../fixtures/testnet/TBTC_api_network-8f71a6037d55.json';
import transactionRecord from '../fixtures/testnet/TBTC_api_transaction_988a16dfdd6be0fa4ab2d3d186df8aba0ff6d7900ceff58e311e11de3cb-79adb3292edb.json';

const COIN = 'TBTC';
const HASH = transactionRecord.body.tx_hash;
const TRANSACTION_URL = `${transactionRecord.url}?include=primary_action&view=summary`;
const LEGACY_TRANSACTION_URL = `${transactionRecord.url}?include=primary_action`;
const TX_STATE_URL = `/${COIN}/api/tx_state/${HASH}?view=summary&limit=10`;
const LEGACY_TX_STATE_URL = `/${COIN}/api/tx_state/${HASH}`;
const NETWORK_URL = networkRecord.url;
const ROUTE = { kind: 'page', page: 'tx', coin: COIN, id: HASH };

function response(status, body) {
    return {
        status,
        ok: status >= 200 && status < 300,
        headers: new Headers(),
        json: vi.fn().mockResolvedValue(structuredClone(body)),
    };
}

function successfulFetch() {
    return vi.fn(async (target) => {
        if (target === TRANSACTION_URL) {
            return response(200, { ...transactionRecord.body, primary_action: actionRecord.body });
        }
        if (target === NETWORK_URL) return response(200, networkRecord.body);
        throw new Error(`Unexpected request: ${target}`);
    });
}

function clientFor(fetch) {
    return createApiClient({ fetch, sleep: async () => {} });
}

afterEach(cleanup);

describe('TransactionPage boot reads', () => {
    it('reuses every boot read without fetching beyond a plain mount', async () => {
        const bootFetch = successfulFetch();
        const client = clientFor(bootFetch);
        await startTxData(client, ROUTE, localStorage);
        const bootCount = bootFetch.mock.calls.length;

        render(
            <StrictMode>
                <TransactionPage client={client} coin={COIN} id={HASH} />
            </StrictMode>,
        );
        expect(await screen.findByText(HASH)).toBeTruthy();
        expect(bootFetch).toHaveBeenCalledTimes(bootCount);

        cleanup();
        const plainFetch = successfulFetch();
        render(<TransactionPage client={clientFor(plainFetch)} coin={COIN} id={HASH} />);
        expect(await screen.findByText(HASH)).toBeTruthy();
        expect(bootCount).toBe(plainFetch.mock.calls.length);
    });

    it('retries a rejected boot transaction read when the page mounts', async () => {
        let transactionAttempts = 0;
        const fetch = vi.fn(async (target) => {
            if (target === TRANSACTION_URL || target === LEGACY_TRANSACTION_URL) {
                transactionAttempts += 1;
                return transactionAttempts <= 2
                    ? response(400, { error: 'boot failed' })
                    : response(200, {
                        ...transactionRecord.body,
                        primary_action: actionRecord.body,
                    });
            }
            if (target === NETWORK_URL) return response(200, networkRecord.body);
            if (target === TX_STATE_URL || target === LEGACY_TX_STATE_URL) {
                return response(404, { error: 'not found' });
            }
            throw new Error(`Unexpected request: ${target}`);
        });
        const client = clientFor(fetch);

        await expect(startTxData(client, ROUTE, localStorage)).resolves.toBeNull();
        render(<TransactionPage client={client} coin={COIN} id={HASH} />);

        expect(await screen.findByText(HASH)).toBeTruthy();
        expect(transactionAttempts).toBe(3);
        expect(fetch.mock.calls.map(([target]) => target)).toEqual([
            TRANSACTION_URL,
            NETWORK_URL,
            LEGACY_TRANSACTION_URL,
            TX_STATE_URL,
            LEGACY_TX_STATE_URL,
            TRANSACTION_URL,
        ]);
    });
});
