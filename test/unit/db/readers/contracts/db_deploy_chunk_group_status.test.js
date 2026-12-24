'use strict';

const { expect, makeConfig, makeDb } = require('../db_contract_meta.test/support/helpers.js');

function config(source = 'source-address', codeHash = 'a'.repeat(64)) {
    return makeConfig({
        coin: 'RTEST', type: 'api',
        data: { method: 'getDeployChunkGroup', type: 'source', search: source,
            query: { code_hash: codeHash } }
    });
}

describe('Database#getDeployChunkGroup', function () {
    it('reports an immediate or deferred consumption marker', async function () {
        const db = makeDb();
        const calls = [];
        db.doQuery = async (_config, sql, args) => {
            calls.push({ sql, args });
            if (sql.includes('UNION ALL')) return [{
                consuming_action_index: 88, assembler_action_index: 77
            }];
            return [{ action_index: 70, chunk_index: 0, total_chunks: 2, status: 'valid' }];
        };
        const [result] = await db.getDeployChunkGroup(config());
        expect(result.consumed).to.equal(true);
        expect(result.consuming_action_index).to.equal(88);
        expect(result.assembler_action_index).to.equal(77);
        expect(result.carriers).to.have.lengthOf(1);
        expect(calls[0].args).to.deep.equal([
            'source-address', 'a'.repeat(64), 'source-address', 'a'.repeat(64)
        ]);
    });

    it('reports carriers without treating them as consumed', async function () {
        const db = makeDb();
        db.doQuery = async (_config, sql) => sql.includes('UNION ALL') ? [] : [{
            action_index: 70, chunk_index: 0, total_chunks: 2, status: 'valid'
        }];
        const [result] = await db.getDeployChunkGroup(config());
        expect(result.consumed).to.equal(false);
        expect(result.consuming_action_index).to.equal(null);
        expect(result.carriers).to.have.lengthOf(1);
    });
});
