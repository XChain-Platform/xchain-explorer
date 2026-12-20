/*********************************************************************
 * Copyright © 2025-2026 Dankest, LLC
 * SPDX-License-Identifier: AGPL-3.0-or-later
 ********************************************************************/

'use strict';

const assert = require('assert');
const merkle = require('../../../../src/consensus/merkle.js');
const { api } = require('../../../../src/explorer/routes/api_methods.js');
const { ROUTE_CLASSES } = require('../../../../src/http/cache_control.js');
const { pageOptions, buildProof, processRowsRequest, processProofRequest } = require('../../../../src/explorer/mount/anchor_rows.js');

function proofFixture(){
    const json = ['{"id":1}', '{"id":2}', '{"id":3}'];
    const leaves = json.map(value => merkle.leafHash(merkle.joinFields(['XCAROW', '1', 'matches', value])));
    const root = merkle.toHex(merkle.fixedMerkleRoot(leaves));
    return { batch: { network: 'regtest', row_root: root, row_count: 3, match_count: 3 },
        rows: json.map((row_json, leaf_index) => ({ kind: 'matches', row_key: String(leaf_index),
            leaf_index, leaf_hash: merkle.toHex(leaves[leaf_index]), row_json })) };
}

describe('anchor row routes', function(){
    it('serves the content-addressed API routes from express listeners with their cache class', function(){
        assert.strictEqual(api['/{COIN}/api/anchor_rows/{NETWORK}/{ROW_ROOT}'], undefined);
        assert.strictEqual(ROUTE_CLASSES['/:coin/api/anchor_rows/:network/:rowRoot'], 'tip');
        assert.strictEqual(ROUTE_CLASSES['/:coin/api/proof/anchor-row/:network/:rowRoot/:leafIndex'], 'noStore');
    });

    it('builds a proof that recomputes the committed root', function(){
        const fixture = proofFixture();
        const proof = buildProof(fixture, 2);
        assert.strictEqual(proof.row_json, '{"id":3}');
        assert.strictEqual(merkle.verifyFixedMerkleProof(proof.row_root,
            merkle.leafHash(merkle.joinFields(['XCAROW', '1', proof.kind, proof.row_json])),
            proof.leaf_index, proof.siblings), true);
    });

    it('refuses a mirrored leaf hash that does not match the exact row JSON', function(){
        const fixture = proofFixture();
        fixture.rows[1].row_json = '{"id":999}';
        assert.throws(() => buildProof(fixture, 1), /leaf hash mismatch/);
    });

    it('serves the paged API through the explicit multi-key route', async function(){
        const fixture = proofFixture();
        let sent;
        const explorer = { db: { pools: { RDOGE: {} }, getAnchorRows: async () => [fixture] },
            mirrorGate: () => ({ blocked: null }) };
        const req = { params: { coin: 'rdoge', network: 'regtest', rowRoot: fixture.batch.row_root },
            query: { limit: '2' } };
        const res = { status(code){ sent = { code }; return this; }, json(body){ sent = body; return this; } };
        await processRowsRequest(explorer, req, res);
        assert.strictEqual(sent, fixture);
    });

    it('validates page limits and proof indexes before reading', async function(){
        assert.strictEqual(pageOptions({ limit: '101' }).code, 'INVALID_LIMIT');
        let sent;
        const res = { status(code){ sent = { code }; return this; }, json(body){ sent.body = body; return this; } };
        await processProofRequest({}, { params: { leafIndex: '-1' } }, res);
        assert.deepStrictEqual(sent, { code: 400, body: { error: 'Invalid leaf index', code: 'INVALID_LEAF_INDEX' } });
    });
});
