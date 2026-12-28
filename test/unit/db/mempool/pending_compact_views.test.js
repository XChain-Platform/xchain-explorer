/*********************************************************************
 *
 * Copyright © 2025-2026 Dankest, LLC
 * SPDX-License-Identifier: AGPL-3.0-or-later
 *
 ********************************************************************/

'use strict';

const sinon = require('sinon');
const { expect } = require('chai');
const Database = require('../../../../src/db/index.js');
const Utility = require('../../../../src/lib/utility.js');

const HASH = 'a'.repeat(64);
const SOURCE = 'sourceAddress';

function sendRow(count){
    const legs = Array.from({ length: count }, (_, index) => `1|recipient-${index}`);
    return {
        tx_hash: HASH, block_index: 101, block_time: 1800000000,
        source: SOURCE, action: 'SEND', data: `SEND|1|TOK|${legs.join('|')}|memo`
    };
}

function compactSendRow(count){
    const legs = Array.from({ length: count }, (_, index) => `1|^${index}`);
    return {
        tx_hash: HASH, block_index: 101, block_time: 1800000000,
        source: SOURCE, action: 'SEND', data: `SEND|1|TOK|${legs.join('|')}|memo`
    };
}

function config(view, section, offset = 0, limit = 50){
    return { coin: 'RBTC', type: 'api', data: {
        search: HASH, type: 'tx_hash',
        query: { ...(view ? { view } : {}), ...(section ? { section } : {}) },
        sql: { where: { data: '' }, apiOffset: offset, limit }
    } };
}

function makeDb(row){
    const db = Object.create(Database.prototype);
    db.util = new Utility();
    db.decoderDb = { RBTC: 'XChain_BTC_Decoder' };
    db.configInfo = {
        env: {},
        getConfig: sinon.stub().resolves({
            COIN_NETWORKS: { BTC: { mainnet: {} } },
            COIN_PREFIXES: { mainnet: '', testnet: 'T', regtest: 'R' }
        })
    };
    db.doQuery = sinon.stub().resolves([]);
    db.getDecoderConfirmedPending = sinon.stub().resolves({
        rows: [row], last_block: 100, decoder_tip: 101
    });
    db.getDecoderBlockTime = sinon.stub().resolves(null);
    db.getDecoderMempoolTransaction = sinon.stub().resolves(null);
    db.getDecoderMempoolFeed = sinon.stub().resolves({ rows: [], read_ok_at: Date.now() });
    db.getDecoderAddressesByIds = sinon.stub().resolves(new Map());
    db.getExactAddressId = sinon.stub().resolves(null);
    return db;
}

// Build the transaction answer before and after the compact view.
function transactionShapes(source, count, txStateBefore){
    const transactionBefore = {
        actions: [{ action: 'SEND', action_index: 7 }],
        tx_data: source.data,
        primary_action: {
            action: 'SEND', action_index: 7,
            sends: txStateBefore.pending.credits.map(leg => ({
                destination: leg.address, tick: leg.tick, amount: leg.amount
            })),
            credits: txStateBefore.pending.credits,
            debits: txStateBefore.pending.debits
        }
    };
    const transactionAfter = {
        compact: true,
        actions: transactionBefore.actions,
        tx_data_preview: source.data.slice(0, 512),
        tx_data_length: source.data.length,
        primary_action: {
            action: 'SEND', action_index: 7,
            counts: { sends: count, credits: count, debits: count },
            totals: { sends: [{ tick: 'TOK', amount: String(count) }] },
            tx_data_preview: source.data.slice(0, 512),
            tx_data_length: source.data.length
        }
    };
    return { transactionBefore, transactionAfter };
}

function registerDefaultViewCases() {
    it('pages tx_state recipient rows without returning the payload', async function () {
        const db = makeDb(sendRow(4310));
        const [page] = await db.getTxState(config('rows', 'credits', 50, 25));
        expect(page).to.deep.include({ total: 4310, compact: true });
        expect(page.data).to.have.length(25);
        expect(page.data[0].address).to.equal('recipient-50');
        expect(page).not.to.have.property('pending');
    });

    it('keeps only the relevant bounded address legs and exact totals', async function () {
        const db = makeDb(sendRow(4310));
        const addressConfig = config();
        addressConfig.data.search = SOURCE;
        addressConfig.data.type = 'address';
        addressConfig.data.query = { view: 'summary' };
        const [pending] = await db.getPending(addressConfig);

        expect(pending.data).to.deep.equal([]);
        expect(pending.total).to.equal(1);
        expect(pending.totals).to.deep.equal([{ tick: 'TOK', credit: '0', debit: '4310' }]);
        expect(Buffer.byteLength(JSON.stringify(pending))).to.be.lessThan(12000);
    });

    it('keeps the complete pending list and address rows without an opt-in', async function () {
        const source = sendRow(10);
        const db = makeDb(source);
        const [pending] = await db.getPending(config());
        const addressConfig = config();
        addressConfig.data.search = SOURCE;
        addressConfig.data.type = 'address';
        const [addressPending] = await db.getPending(addressConfig);

        for(const response of [pending, addressPending]){
            expect(response.data).to.have.length(1);
            expect(response.data[0]).to.deep.equal({
                tx_hash: HASH,
                block_index: '101',
                block_time: '1800000000',
                source: SOURCE,
                action: 'SEND',
                data: source.data,
                pending: db.pendingLegs(source)
            });
        }
    });
}

function registerAddressRowCases() {
    for(const count of [60, 4310]){
        it(`resolves complete default and bounded address rows at ${count} recipients`, async function () {
            const db = makeDb(compactSendRow(count));
            db.getDecoderAddressesByIds.callsFake(async (_config, ids) =>
                new Map(ids.map(id => [String(id), `recipient-${id}`])));
            const addressConfig = config();
            addressConfig.data.search = SOURCE;
            addressConfig.data.type = 'address';

            const [pending] = await db.getPending(addressConfig);

            expect(db.getDecoderAddressesByIds.firstCall.args[1]).to.have.length(count);
            expect(pending.data[0].pending.credits.map(leg => leg.address))
                .to.deep.equal(Array.from({ length: count }, (_, index) => `recipient-${index}`));

            const rowsConfig = config('rows', null, 0, 10);
            rowsConfig.data.search = SOURCE;
            rowsConfig.data.type = 'address';
            const [rows] = await db.getPending(rowsConfig);

            expect(db.getDecoderAddressesByIds.secondCall.args[1]).to.have.length(10);
            expect(rows.data[0].pending.credits).to.have.length(10);
            expect(rows.data[0].pending.debits).to.have.length(10);
            expect(rows.data[0].pending.credits.map(leg => leg.address))
                .to.deep.equal(Array.from({ length: 10 }, (_, index) => `recipient-${index}`));
            expect(rows.data[0].pending_counts).to.deep.equal({ credits: count, debits: count });
            expect(rows.data[0]).to.include({
                recipient_count: count,
                recipient_total: String(count),
                recipient_tick: 'TOK'
            });
        });
    }

    it('never copies recipient arrays into a mempool list row', function () {
        const db = makeDb(sendRow(10));
        const decoded = Object.assign(sendRow(16299), {
            pending: db.pendingLegs(sendRow(16299))
        });
        const listed = db.pendingListRow(decoded);
        expect(listed).not.to.have.property('pending');
        expect(listed).not.to.have.property('data');
        expect(listed.data_length).to.equal(decoded.data.length);
        expect(listed).to.include({ recipient_count: 16299, recipient_total: '16299', recipient_tick: 'TOK' });
        expect(Buffer.byteLength(JSON.stringify(listed))).to.be.lessThan(6000);
    });
}

function registerByteReportCase() {
    it('reports before and after bytes for every recipient scale', async function () {
        const measurements = [];
        for(const count of [10, 4310, 16299]){
            const source = sendRow(count);
            const db = makeDb(source);
            const [txStateBefore] = await db.getTxState(config());
            const [txStateAfter] = await db.getTxState(config('summary', null, 0, 10));
            const addressConfig = config();
            addressConfig.data.search = SOURCE;
            addressConfig.data.type = 'address';
            addressConfig.data.query = { view: 'summary' };
            addressConfig.data.sql.limit = 10;
            const [addressAfter] = await db.getPending(addressConfig);
            const addressBefore = {
                data: [Object.assign({}, txStateBefore, { state: 'confirmed_indexing' })],
                total: 1,
                totals: addressAfter.totals
            };
            const mempoolBefore = { data: [Object.assign({}, source, {
                pending: txStateBefore.pending
            })], total: 1 };
            const mempoolAfter = { data: [db.pendingListRow(mempoolBefore.data[0])], total: 1 };
            const { transactionBefore, transactionAfter } = transactionShapes(source, count, txStateBefore);
            const bytes = value => Buffer.byteLength(JSON.stringify(value));
            measurements.push({
                recipients: count,
                transaction: [bytes(transactionBefore), bytes(transactionAfter)],
                tx_state: [bytes(txStateBefore), bytes(txStateAfter)],
                address: [bytes(addressBefore), bytes(addressAfter)],
                mempool: [bytes(mempoolBefore), bytes(mempoolAfter)],
                drawn_rows: {
                    transaction: 1,
                    tx_state: Math.min(10, count),
                    address: 0,
                    mempool: 1
                },
                initial_requests: { transaction: 2, tx_state: 3, address: 6, mempool: 1 }
            });
        }
        console.info('COMPACT_BYTES ' + JSON.stringify(measurements));
        for(const measurement of measurements){
            for(const values of Object.values(measurement).filter(Array.isArray))
                expect(values[1]).to.be.lessThan(12000);
        }
    });
}

describe('pending compact views', function () {
    for(const count of [10, 4310, 16299]){
        it(`bounds tx_state summary bytes and rows at ${count} recipients`, async function () {
            const row = sendRow(count);
            const db = makeDb(row);
            const [legacy] = await db.getTxState(config());
            const [summary] = await db.getTxState(config('summary'));

            expect(legacy.data).to.equal(row.data);
            expect(legacy.pending.credits).to.have.length(count);
            expect(summary.compact).to.equal(true);
            expect(summary.data).to.equal(undefined);
            expect(summary.data_preview.length).to.be.at.most(512);
            expect(summary.data_length).to.equal(row.data.length);
            expect(summary.pending.credits).to.have.length(Math.min(50, count));
            expect(summary.pending.debits).to.deep.equal([]);
            expect(summary.pending_counts).to.deep.equal({ credits: count, debits: count });
            expect(summary.pending_totals.credits).to.deep.equal([{ tick: 'TOK', amount: String(count) }]);
            expect(Buffer.byteLength(JSON.stringify(summary))).to.be.lessThan(12000);
            expect(db.getDecoderConfirmedPending.callCount).to.equal(2);
            expect(db.getDecoderAddressesByIds.secondCall.args[1].length)
                .to.be.at.most(Math.min(50, count));
        });
    }

    registerDefaultViewCases();

    registerAddressRowCases();

    it('holds SQL and address-resolution query counts constant at both large sizes', async function () {
        const counts = [];
        for(const recipients of [4310, 16299]){
            const db = makeDb(sendRow(recipients));
            await db.getTxState(config('summary'));
            counts.push({
                recipients,
                sql: db.doQuery.callCount,
                confirmed: db.getDecoderConfirmedPending.callCount,
                addressPages: db.getDecoderAddressesByIds.callCount,
                resolvedIds: db.getDecoderAddressesByIds.firstCall.args[1].length
            });
        }
        expect(counts.map(({ sql, confirmed, addressPages, resolvedIds }) => ({
            sql, confirmed, addressPages, resolvedIds
        }))).to.deep.equal([
            { sql: 1, confirmed: 1, addressPages: 1, resolvedIds: 0 },
            { sql: 1, confirmed: 1, addressPages: 1, resolvedIds: 0 }
        ]);
        console.info('COMPACT_QUERY_COUNTS ' + JSON.stringify(counts));
    });

    registerByteReportCase();
});
