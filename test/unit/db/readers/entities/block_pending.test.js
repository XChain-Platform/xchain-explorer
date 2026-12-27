'use strict';

const sinon = require('sinon');
const { expect } = require('chai');

const Database = require('../../../../../src/db/index.js');
const Utility = require('../../../../../src/lib/utility.js');

function config(height = '101') {
    return {
        coin: 'RBTC',
        type: 'api',
        data: {
            search: height,
            sql: { where: { data: 'b1.block_index=?' } },
        },
    };
}

function decoderRows(count) {
    return Array.from({ length: count }, (_, index) => ({
        block_index: 101,
        timestamp: 1800000000,
        block_hash: 'b'.repeat(64),
        tx_hash: String(index).padStart(64, '0'),
        action: 'SEND',
        data: `SEND|0|TOK|246|destination${index}`,
    }));
}

function makeDb(rows) {
    const db = Object.create(Database.prototype);
    db.util = new Utility();
    db.decoderDb = { RBTC: 'XChain_BTC_Decoder' };
    db.doQuery = sinon.stub().resolves([]);
    db.doDecoderQuery = sinon.stub().resolves(rows);
    db.getPendingIndexerSummary = sinon.stub().resolves({
        last_block: '100',
        decoder_tip: '101',
        state: 'catching_up',
        wait_clears_at: '2026-12-26T20:00:00.000Z',
    });
    return db;
}

function registerFixedReadCases() {
    for (const count of [2, 200]) {
        it(`keeps reads fixed for ${count} XChain transactions`, async function () {
            const db = makeDb(decoderRows(count));

            const [block] = await db.getBlock(config());

            expect(block).to.include({
                block_index: '101',
                timestamp: '1800000000',
                block_hash: 'b'.repeat(64),
                state: 'confirmed_indexing',
            });
            expect(block.transactions).to.have.length(count);
            expect(block.transactions[0]).to.include({ action: 'SEND', action_index: null });
            expect(block.indexer).to.deep.equal({
                last_block: '100',
                decoder_tip: '101',
                state: 'catching_up',
                wait_clears_at: '2026-12-26T20:00:00.000Z',
            });
            expect(db.doQuery.callCount).to.equal(1);
            expect(db.doDecoderQuery.callCount).to.equal(1);
            expect(db.doDecoderQuery.firstCall.args[1]).to.include('block_hash.hash AS block_hash');
            expect(db.doDecoderQuery.firstCall.args[1]).to.include('block_hash.id=b.block_hash_id');
        });
    }
}

describe('Database#getBlock decoder gap', function () {
    registerFixedReadCases();

    it('keeps an indexed block response unchanged and skips the decoder', async function () {
        const indexed = {
            block_index: 101,
            timestamp: 1800000000,
            ledger_hash: 'ledger',
            actions_hash: 'actions',
            contract_hash: 'contract',
            state_hash: 'state',
        };
        const db = makeDb(decoderRows(2));
        db.doQuery.resolves([indexed]);

        const [block] = await db.getBlock(config());

        expect(block).to.deep.equal(indexed);
        sinon.assert.notCalled(db.doDecoderQuery);
    });

    it('returns null for a height above the decoder tip', async function () {
        const db = makeDb([]);

        const [block] = await db.getBlock(config('102'));

        expect(block).to.equal(null);
        expect(db.doDecoderQuery.callCount).to.equal(1);
    });

    it('returns null when the decoder replica has no block tables', async function () {
        const db = makeDb([]);
        db.doDecoderQuery.rejects(Object.assign(new Error('no such table'), { errno: 1146 }));

        const [block] = await db.getBlock(config());

        expect(block).to.equal(null);
    });

    it('does not turn a decoder read failure into a not-found block', async function () {
        const db = makeDb([]);
        db.doDecoderQuery.rejects(new Error('decoder unavailable'));

        let error;
        try { await db.getBlock(config()); } catch(caught) { error = caught; }
        expect(error).to.have.property('message', 'decoder unavailable');
    });
});
