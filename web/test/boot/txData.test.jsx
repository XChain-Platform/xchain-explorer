// Copyright © 2025-2026 Dankest, LLC
// SPDX-License-Identifier: AGPL-3.0-or-later

import { describe, expect, it, vi } from 'vitest';

import { createApiClient } from '../../src/api/client.js';
import { startTxData } from '../../src/shell/bootData/tx.js';
import actionRecord from '../fixtures/testnet/TBTC_api_action_566-2c40ed38f9ee.json';
import networkRecord from '../fixtures/testnet/TBTC_api_network-8f71a6037d55.json';
import transactionRecord from '../fixtures/testnet/TBTC_api_transaction_988a16dfdd6be0fa4ab2d3d186df8aba0ff6d7900ceff58e311e11de3cb-79adb3292edb.json';

const COIN = 'TBTC';
const HASH = transactionRecord.body.tx_hash;
const TRANSACTION_URL = `${transactionRecord.url}?include=primary_action`;
const ACTION_URL = actionRecord.url;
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
        if (target === TRANSACTION_URL) return response(200, transactionRecord.body);
        if (target === NETWORK_URL) return response(200, networkRecord.body);
        if (target === ACTION_URL) return response(200, actionRecord.body);
        throw new Error(`Unexpected request: ${target}`);
    });
}

function clientFor(fetch) {
    return createApiClient({ fetch, sleep: async () => {} });
}

describe('transaction boot data', () => {
    it('starts every cold transaction read before the component mounts', async () => {
        const fetch = successfulFetch();

        await startTxData(clientFor(fetch), ROUTE, localStorage);

        expect(fetch.mock.calls.map(([target]) => target)).toEqual([
            TRANSACTION_URL,
            NETWORK_URL,
            ACTION_URL,
        ]);
    });

    it('returns null when the route lacks a usable transaction identity', () => {
        const client = { prefetch: vi.fn() };

        expect(startTxData(client, { kind: 'page', page: 'tx', coin: COIN }, localStorage))
            .toBeNull();
        expect(client.prefetch).not.toHaveBeenCalled();
    });
});
