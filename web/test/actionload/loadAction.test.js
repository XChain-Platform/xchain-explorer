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
import { loadAction, loadActionProof } from '../../src/pages/action/loadAction.js';
import actionRecord from '../fixtures/testnet/TBTC_api_action_566-2c40ed38f9ee.json';
import { createFetchCounter } from '../helpers/fetchCounter.js';

const ACTION_URL = '/TBTC/api/action/566';
const PROOF_URL = '/TBTC/api/proof/action/566';

function setup(respond) {
    const counter = createFetchCounter(respond);
    const client = createApiClient({ fetch: counter.fetch, sleep: async () => {} });
    return { client, counter };
}

describe('loadAction', () => {
    it.each([null, undefined, ''])('returns a miss without a request for index %s', async (index) => {
        const { client, counter } = setup(() => ({ body: actionRecord.body }));

        await expect(loadAction(client, 'TBTC', index)).resolves.toEqual({ miss: true });
        expect(counter.urls()).toEqual([]);
    });

    it('loads the recorded action with one request and normalizes nullable lists', async () => {
        const { client, counter } = setup(() => ({ body: actionRecord.body }));

        const result = await loadAction(client, 'TBTC', '566');

        expect(counter.urls()).toEqual([`${ACTION_URL}?view=summary`]);
        expect(counter.repeats()).toEqual([]);
        expect(result.debits).toHaveLength(1);
        expect(result).toMatchObject({
            miss: false,
            action: { action: 'EXECUTE' },
            debits: [{ tick: 'XCHAIN', amount: '0.01399' }],
            credits: [],
            escrows: [],
        });
    });

    it.each([404, 400])('returns a miss for a %s response after one request', async (status) => {
        const { client, counter } = setup(() => ({ status, body: { error: 'not found' } }));

        await expect(loadAction(client, 'TBTC', '566')).resolves.toEqual({ miss: true });
        expect(counter.urls()).toEqual(status === 404
            ? [`${ACTION_URL}?view=summary`, ACTION_URL]
            : [`${ACTION_URL}?view=summary`]);
    });

    it('returns a miss for a successful body without an action index', async () => {
        const { client, counter } = setup(() => ({ body: {} }));

        await expect(loadAction(client, 'TBTC', '566')).resolves.toEqual({ miss: true });
        expect(counter.urls()).toEqual([`${ACTION_URL}?view=summary`]);
    });

    it('rethrows a server failure', async () => {
        const { client } = setup(() => ({ status: 500, body: { error: 'server error' } }));

        await expect(loadAction(client, 'TBTC', '566')).rejects.toMatchObject({ status: 500 });
    });
});

describe('loadActionProof', () => {
    it('loads and returns the proof with one request', async () => {
        const proof = { action_index: '566', proof: ['abc'] };
        const { client, counter } = setup(() => ({ body: proof }));

        await expect(loadActionProof(client, 'TBTC', '566')).resolves.toEqual(proof);
        expect(counter.urls()).toEqual([PROOF_URL]);
        expect(counter.repeats()).toEqual([]);
    });
});
