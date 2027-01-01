// Copyright © 2025-2026 Dankest, LLC
// SPDX-License-Identifier: AGPL-3.0-or-later

const { expect } = require('chai');
const sinon = require('sinon');
const { HASH, SOURCE, DEST, config, row, makeDb } = require('./db_confirmed_pending_rest.test/support/fixtures.js');

const reply = (body) => new Response(JSON.stringify(body));
const inBlock = () => reply({ result: { block_height: 101, sync: { committed_height: 102 } } });
const waiting = { tx_hash: HASH, source: SOURCE, data: `SEND|0|TOK|5|${DEST}`, first_seen: 1 };

// Build a reader whose tracker gives one answer on its own address.
function tracked(name, answer){
    const db = makeDb();
    db.configInfo.env.UTXO_TRACKER_URL_RBTC = `http://${name}.test`;
    sinon.stub(global, 'fetch').callsFake(async () => answer());
    return db;
}

describe('getTxState when a source leaves doubt', function () {
    afterEach(() => sinon.restore());

    it('does not call a mined transaction dropped because it was seen waiting', async function () {
        const db = tracked('doubt1', inBlock);
        db.getDecoderMempoolTransaction.onFirstCall().resolves(waiting);
        await db.getTxState(config());

        const [state] = await db.getTxState(config());

        expect(state).to.include({ state: 'confirmed_indexing', block_index: '101', source: SOURCE });
    });

    it('takes the network answer once the indexer has passed the block of a seen transaction', async function () {
        const db = tracked('doubt5', inBlock);
        db.getDecoderMempoolTransaction.onFirstCall().resolves(waiting);
        await db.getTxState(config());
        db.getDecoderConfirmedPending.resolves({ rows: [], last_block: 101, decoder_tip: 102 });

        const [state] = await db.getTxState(config());

        expect(state).to.include({ state: 'confirmed', block_index: '101' });
    });

    it('reads unavailable when the exact decoder lookup fails for a mined transaction', async function () {
        const db = tracked('doubt2', inBlock);
        db.getDecoderConfirmedPending.resolves({ rows: [], saturated: true, last_block: 50, decoder_tip: 102 });
        db.getDecoderConfirmedTransaction = sinon.stub().rejects(new Error('db down'));

        const [state] = await db.getTxState(config('1'.repeat(64)));

        expect(state).to.include({ state: 'unavailable', block_index: null });
    });

    it('does not claim the mempool misses a transaction it could not search, with no encoder', async function () {
        const db = tracked('doubt3', () => reply({ result: null }));
        db.getDecoderMempoolTransaction.resolves({ lookup_incomplete: true });

        const [state] = await db.getTxState(config('2'.repeat(64)));

        expect(state.state).to.equal('unavailable');
    });

    it('still reports dropped when the network no longer holds a seen transaction', async function () {
        const db = tracked('doubt4', () => reply({ result: null }));
        db.getDecoderMempoolTransaction.onFirstCall().resolves(waiting);
        db.getDecoderConfirmedPending.resolves({ rows: [row('f'.repeat(64))], last_block: 100, decoder_tip: 101 });
        await db.getTxState(config());

        const [state] = await db.getTxState(config());

        expect(state.state).to.equal('dropped');
    });
});
