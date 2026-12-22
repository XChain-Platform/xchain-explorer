/*********************************************************************
 * Copyright © 2025-2026 Dankest, LLC
 * SPDX-License-Identifier: AGPL-3.0-or-later
 ********************************************************************/

'use strict';

const assert = require('assert');
const readers = require('../../../../src/db/readers/anchor_rows.js');
const merkle = require('../../../../src/consensus/merkle.js');

function fixture(size){
    const body = { matches: Array.from({ length: size }, (_, i) => ({ id: i, value: 'row-' + i })) };
    const indexRows = body.matches.map((row, i) => ({
        kind: 'matches', row_key: String(i), leaf_index: i,
        row_json: JSON.stringify(row),
        leaf_hash: merkle.toHex(merkle.leafHash(merkle.joinFields(['XCAROW', '1', 'matches', JSON.stringify(row)])))
    }));
    const root = merkle.toHex(merkle.fixedMerkleRoot(indexRows.map(row => row.leaf_hash)));
    const batch = { network: 'regtest', row_root: root, author: 'publisher', batch_seq: 7,
        row_count: size, match_count: size, body_json: JSON.stringify(body), status: 'anchored',
        anchor_txid: 'ab'.repeat(32), doge_block: 99 };
    let statements = 0;
    const db = {
        checkpointDb: { RDOGE: { name: 'fixture_hub' } },
        doQuery: async (_config, sql) => {
            statements++;
            if(String(sql).includes('anchor_root_batches')) return [batch];
            const limited = /LIMIT (\d+)/.exec(String(sql));
            return limited ? indexRows.slice(0, Number(limited[1])) : indexRows;
        }
    };
    db.getAnchorRows = readers.getAnchorRows;
    return { db, root, statements: () => statements };
}

describe('anchor row reader', function(){
    for(const size of [10, 1000]){
        it('reads a ' + size + '-row batch in two statements', async function(){
            const f = fixture(size);
            const result = (await f.db.getAnchorRows({ coin: 'RDOGE', data: {} },
                'regtest', f.root, { all: true }))[0];
            assert.strictEqual(f.statements(), 2);
            assert.strictEqual(result.rows.length, size);
            assert.strictEqual(result.rows[size - 1].row_json, JSON.stringify({ id: size - 1, value: 'row-' + (size - 1) }));
        });
    }

    it('keeps the public page bounded without adding statements', async function(){
        const f = fixture(1000);
        const result = (await f.db.getAnchorRows({ coin: 'RDOGE', data: {} },
            'regtest', f.root, { limit: 10, after: -1 }))[0];
        assert.strictEqual(f.statements(), 2);
        assert.strictEqual(result.rows.length, 10);
    });
});
