// Copyright © 2025-2026 Dankest, LLC
// SPDX-License-Identifier: AGPL-3.0-or-later

import { createRequire } from 'node:module';
import { describe, expect, it } from 'vitest';

import {
    KEYSET_ENDPOINTS, KEYSET_LISTS, keysetCursor, keysetKey, positionKey,
} from '../../src/lists/keysetLists.js';

const require = createRequire(import.meta.url);
const { KEYSET_METHODS, keysetColumn } = require('../../../src/db/query_sql/keyset.js');
const { cursorField } = require('../../../src/db/query_sql/offset_cursors.js');

describe('KEYSET_LISTS', () => {
    it('registers every API keyset method exposed by a web endpoint', () => {
        const methods = [...Object.values(KEYSET_LISTS), ...Object.values(KEYSET_ENDPOINTS)]
            .map(({ method }) => method).sort();
        const exposed = [...KEYSET_METHODS].filter((method) => methods.includes(method));
        expect(methods).toEqual([...new Set(exposed)].sort());
    });

    it('keys each list on the API cursor columns', () => {
        [...Object.values(KEYSET_LISTS), ...Object.values(KEYSET_ENDPOINTS)].forEach(({ method, key }) => {
            const column = KEYSET_METHODS.has(method)
                ? keysetColumn(method)
                : cursorField(method).replace(/^\w+\./, '');
            expect(key).toEqual(column);
        });
    });

    it('answers client endpoints from their API route', () => {
        expect(keysetKey('blocks')).toBe('block_index');
        expect(keysetKey('priceSnapshots')).toBe('id');
        expect(keysetKey('sends')).toBe('action_index');
        expect(positionKey('sends')).toBe('action_index');
        expect(positionKey('addressDestroys')).toBe('action_index');
        expect(positionKey('blocks')).toBeNull();
        expect(keysetCursor('anchors', { action_index: 20, section_index: 3 })).toBe('[20,3]');
    });

    it('registers every formerly double-cap-limited list family', () => {
        const segments = [
            'xcalls', 'cross_chain_matches', 'cross_chain_settlements',
            'dispenser_expires', 'dispenser_closes', 'dispenser_cancels', 'dispenser_edits',
            'governance_proposals', 'governance_votes', 'peers', 'consensus_state',
            'configs', 'telemetry_pings', 'oracle_prices', 'anchors', 'attestations', 'markets',
            'order_matches', 'order_expires', 'sends', 'deploy_chunks', 'contract_delegations',
            'delegation_revocations', 'collects', 'contract_stakes', 'contract_unstakes',
            'swap_matches', 'swap_expires', 'collectibles', 'destroys', 'airdrops',
            'fees', 'controllers', 'validators', 'validator_capabilities', 'capability_snapshots',
            'checkpoints', 'reorgs', 'rewards', 'full_node_verifications', 'slash_events',
            'capability_slash_events', 'slash_proposals', 'attest_validator_stats', 'holders',
            'emissions',
        ];
        segments.forEach((segment) => expect(KEYSET_LISTS[segment], segment).toBeDefined());
        ['credits', 'debits', 'escrows', 'tokens', 'votes'].forEach((segment) => {
            expect(KEYSET_LISTS[segment], segment).toBeUndefined();
        });
        expect(KEYSET_ENDPOINTS.marketHistory).toBeDefined();
        expect(KEYSET_ENDPOINTS.marketOrders).toBeDefined();
    });
});
