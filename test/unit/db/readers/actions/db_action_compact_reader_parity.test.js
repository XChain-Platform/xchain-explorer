/*********************************************************************
 *
 * Copyright (c) 2025-2026 Dankest, LLC
 * SPDX-License-Identifier: AGPL-3.0-or-later
 *
 ********************************************************************/

'use strict';

const assert = require('assert');
const path = require('path');
const { pathToFileURL } = require('url');
const proxyquire = require('proxyquire');
const Utility = require('../../../../../src/lib/utility.js');
const { createConfigInfoStub } = require('../../../../fixtures/mock-config.js');
const { makeConfig } = require('../../../../fixtures/mock-query-args.js');
const { GENERIC_ROW } = require('../../../../fixtures/action-detail-capture.js');
const { ACTION_TYPES } = require('../../../../../src/action-detail');

const Database = proxyquire('../../../../../src/db/index.js', {
    './connection.js': proxyquire('../../../../../src/db/connection.js', {
        mariadb: { createPool: () => ({}) }
    })
});

function segmentText(segment) {
    if(Object.hasOwn(segment, 'text')) return String(segment.text ?? '');
    if(Object.hasOwn(segment, 'amount'))
        return [segment.amount, segment.tick].filter((value) => value != null && value !== '').join(' ');
    if(Object.hasOwn(segment, 'address')) return String(segment.address ?? '');
    if(Object.hasOwn(segment, 'action_index')) return String(segment.action_index ?? '');
    if(Object.hasOwn(segment, 'badge')) return ` [${String(segment.badge ?? '')}]`;
    return '';
}

async function makeRenderer() {
    const file = path.resolve(__dirname, '../../../../../web/src/actions/details/index.js');
    return (await import(pathToFileURL(file).href)).actionDetails;
}

async function readFixture(type, actionFormat, compact) {
    const configInfo = createConfigInfoStub();
    const util = new Utility(configInfo);
    const db = new Database({ configInfo, util });
    db.schemaTableMemo = { BTC: { bet_edits: { present: true, at: Date.now() } } };
    const config = makeConfig({ coin: 'BTC' });
    if(compact) config.data.query = { view: 'summary' };
    let call = 0;
    db.doQuery = async function(_config, statement, args) {
        call++;
        if(call === 1) return [{ action: type }];
        if(/information_schema\.TABLES/i.test(statement))
            return (args || []).map((name) => ({ TABLE_NAME: name }));
        if(/information_schema\.COLUMNS/i.test(statement))
            return (args || []).map((name) => ({ COLUMN_NAME: name }));
        if(/SELECT 'sends' AS kind/.test(statement)) return [];
        if(/LEFT\(t\.data/.test(statement))
            return [{ tx_data_preview: 'A|B|', tx_data_length: 4 }];
        return [Object.assign({}, GENERIC_ROW, {
            action_format: actionFormat,
            version: actionFormat,
            batch_chunk_index: 1,
            batch_total_chunks: 3,
            batch_window_start: 1700000000,
            batch_window_end: 1700003600,
            batch_row_count: 2
        })];
    };
    const data = compact
        ? await db.getCompactActionData(config, 42)
        : await db.getActionData(config, 42);
    return { db, data };
}

function sendLeg(index, tokens, status = 'valid') {
    const tick = tokens[index % tokens.length];
    return {
        destination: `recipient-${index}`,
        address: `recipient-${index}`,
        tick,
        amount: '1',
        memo: null,
        status
    };
}

async function readSendFixture({ count, compact, tokens = ['TOK'], status = 'valid' }) {
    const configInfo = createConfigInfoStub();
    const util = new Utility(configInfo);
    const db = new Database({ configInfo, util });
    const config = makeConfig({ coin: 'BTC' });
    if(compact) config.data.query = { view: 'summary' };
    const allLegs = Array.from({ length: count }, (_, index) => sendLeg(index, tokens, status));
    const totals = tokens.map((tick) => ({
        tick,
        amount: String(allLegs.filter((leg) => leg.tick === tick).length)
    }));
    let call = 0;
    let rowsRead = 0;
    const statements = [];
    db.doQuery = async function(_config, statement) {
        call++;
        statements.push(statement);
        let rows;
        if(call === 1) rows = [{ action: 'SEND' }];
        else if(/SELECT 'sends' AS kind/.test(statement)) rows = [
            ...totals.map((row) => ({ kind: 'sends', row_count: Number(row.amount), ...row })),
            ...totals.map((row) => ({ kind: 'credits', row_count: Number(row.amount), ...row })),
            { kind: 'debits', row_count: 1, tick: tokens[0], amount: String(count) }
        ];
        else if(/information_schema\.COLUMNS/i.test(statement)) rows = [{ COLUMN_NAME: 'leg_ordinal' }];
        else if(/FROM\s+sends s1[\s\S]*INNER JOIN actions/i.test(statement)) rows = [{
            action: 'SEND', action_format: 1, action_index: 42, source: 'sender',
            block_index: 100, timestamp: 1_700_000_000, tx_hash: 'hash', tx_index: 7
        }];
        else if(/FROM\s+sends s1[\s\S]*LEFT\s+JOIN index_addresses/i.test(statement))
            rows = /LIMIT 3\s*$/i.test(statement) ? allLegs.slice(0, 3) : allLegs;
        else if(/FROM\s+credits c1/i.test(statement)) {
            const effects = allLegs.map(({ address, tick, amount }) => ({ address, tick, amount }));
            rows = /LIMIT 3\s*$/i.test(statement) ? effects.slice(0, 3) : effects;
        } else if(/FROM\s+debits d1/i.test(statement)) rows = [{ address: 'sender', tick: tokens[0], amount: String(count) }];
        else if(/LEFT\(t\.data/.test(statement)) rows = [{ tx_data_preview: 'SEND|1|TOK|', tx_data_length: 10 }];
        else rows = [];
        rowsRead += Array.isArray(rows) ? rows.length : 0;
        return rows;
    };
    const data = compact
        ? await db.getCompactActionData(config, 42)
        : await db.getActionData(config, 42);
    return { data, db, rowsRead, statements };
}

function visibleActionText(actionDetails, capture) {
    const projected = capture.db.projectActionSummary(capture.data);
    return `${actionDetails('SEND', projected.details || {}, 'BTC').map(segmentText).join('')} | ${projected.status}`;
}

describe('compact action reader visible parity', function () {
    let actionDetails;

    before(async function () {
        actionDetails = await makeRenderer();
    });

    for(const type of ACTION_TYPES){
        for(const actionFormat of [0, 1, 2, 3, 4, 5, 6]){
            it(`${type} format ${actionFormat} matches the full reader`, async function () {
                const fullCapture = await readFixture(type, actionFormat, false);
                const shortCapture = await readFixture(type, actionFormat, true);
                const full = fullCapture.db.projectActionSummary(fullCapture.data);
                const short = shortCapture.db.projectActionSummary(shortCapture.data);
                const fullText = actionDetails(type, full.details || {}, 'BTC').map(segmentText).join('');
                const shortText = actionDetails(type, short.details || {}, 'BTC').map(segmentText).join('');
                assert.strictEqual(shortText, fullText);
                assert.strictEqual(String(short.status ?? ''), String(full.status ?? ''));
                assert.strictEqual(String(short.status_reason ?? ''), String(full.status_reason ?? ''));
            });
        }
    }

    for(const count of [1, 2, 8050]){
        it(`keeps SEND text at ${count} recipient${count === 1 ? '' : 's'}`, async function () {
            const full = await readSendFixture({ count, compact: false });
            const short = await readSendFixture({ count, compact: true });
            assert.strictEqual(visibleActionText(actionDetails, short), visibleActionText(actionDetails, full));
            assert.strictEqual(short.data.sends.length, count > 50 ? 3 : count);
            assert.strictEqual(short.data.counts.sends, count);
            assert.deepStrictEqual(short.data.totals.sends, [{ tick: 'TOK', amount: String(count) }]);
        });
    }

    it('keeps exact mixed-token totals and refused SEND reasons', async function () {
        const full = await readSendFixture({ count: 2, compact: false, tokens: ['AAA', 'BBB'], status: 'invalid: recipient' });
        const short = await readSendFixture({ count: 2, compact: true, tokens: ['AAA', 'BBB'], status: 'invalid: recipient' });
        assert.strictEqual(visibleActionText(actionDetails, short), visibleActionText(actionDetails, full));
        assert.deepStrictEqual(short.data.totals.sends, [
            { tick: 'AAA', amount: '1' }, { tick: 'BBB', amount: '1' }
        ]);
        assert.strictEqual(short.db.projectActionSummary(short.data).status, 'invalid: recipient');
    });

    it('bounds a 16,299-recipient database read and response', async function () {
        const short = await readSendFixture({ count: 16299, compact: true });
        const bytes = Buffer.byteLength(JSON.stringify(short.data));
        assert.strictEqual(short.data.sends.length, 3);
        assert.strictEqual(short.data.credits.length, 3);
        assert(short.statements.some((statement) => /FROM\s+sends s1[\s\S]*LIMIT 3\s*$/i.test(statement)));
        assert(short.statements.some((statement) => /FROM\s+credits c1[\s\S]*LIMIT 3\s*$/i.test(statement)));
        assert.strictEqual(short.statements.length, 11);
        assert.strictEqual(short.rowsRead, 14);
        assert.strictEqual(bytes, 1189);
    });
});
