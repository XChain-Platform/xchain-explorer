'use strict';

// Copyright 2025-2026 Dankest, LLC
// SPDX-License-Identifier: AGPL-3.0-or-later

const assert = require('assert');

const {
    CHECKPOINT_VERSIONS, ANCHOR_ACTIONS_SQL
} = require('../../../src/db/federation_sql.js');
const federationReads = require('../../../src/db/readers/federation_reads.js');
const {
    markerSectionsArmed, withMarkerSections
} = require('../../../src/db/anchors/marker_sections.js');
const { getanchoraction } = require('../../../src/federation/anchor_action.js');

describe('federation marker reads with the marker gate off', function () {
    it('keeps marker sections disabled on both public networks', function () {
        assert.strictEqual(markerSectionsArmed('mainnet'), false);
        assert.strictEqual(markerSectionsArmed('testnet'), false);
        assert.strictEqual(withMarkerSections('a.version IN (0, 3)', 'mainnet'), 'a.version IN (0, 3)');
        assert.strictEqual(withMarkerSections('a.version IN (0, 3)', 'testnet'), 'a.version IN (0, 3)');
    });

    it('uses the origin/develop checkpoint query and arguments', async function () {
        let seen;
        const db = {
            doQuery: async (config, sql, args) => {
                seen = { config, sql, args };
                return [];
            },
        };
        const config = { coin: 'DOGE', data: {} };

        await federationReads.getAnchorActionCandidates.call(
            db, config, 'BTC', 'mainnet', 982272, 17
        );

        assert.strictEqual(seen.config, config);
        assert.strictEqual(seen.sql, ANCHOR_ACTIONS_SQL);
        assert.deepStrictEqual(seen.args, ['BTC', 'mainnet', 982272, 17, ...CHECKPOINT_VERSIONS]);
    });

    it('refuses a version 4 request before reading the database', async function () {
        const db = {
            getMaxBlockIndex: async () => assert.fail('version 4 must be rejected before the tip read'),
            getAnchorActionCandidates: async () => assert.fail('version 4 must be rejected before the anchor read'),
        };

        const result = await getanchoraction({
            db,
            dbConfig: { coin: 'DOGE', data: {} },
            chain: { COIN: 'DOGE', NETWORK: 'mainnet' },
        }, {
            chain: 'BTC', network: 'mainnet', block_index: 982272, checkpoint_seq: 17, version: 4,
        });

        assert.deepStrictEqual(result, { error: 'version must be one of ' + CHECKPOINT_VERSIONS.join(', ') });
    });
});
