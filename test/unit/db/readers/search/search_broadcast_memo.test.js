/*********************************************************************
 *
 * Copyright © 2025-2026 Dankest, LLC
 * Based on XChain Platform by Dankest, LLC - https://dankest.llc
 *
 * SPDX-License-Identifier: AGPL-3.0-or-later
 *
 * This file is part of XChain Platform. Licensed under the GNU Affero
 * General Public License v3.0 or later; see LICENSE.md. A commercial
 * license (without AGPL source-disclosure terms) is available -
 * contact legal@dankest.llc.
 *
 **********************************************************************
 * The broadcast search panel's two bounded prefix branches. index_memos.memo is
 * byte-exact upstream, so the memo branch keeps folding it to the message column's
 * collation. UNION preserves the old OR's deduplication while letting the message
 * prefix use its own index. Engine collation behaviour is pinned separately in
 * test/conformance/broadcast_memo_search.test.js.
 *********************************************************************/

'use strict';

const { sinon, expect, makeConfig, makeDb } = require('../db_contract_meta.test/support/helpers.js');
const { withIndexProbe, panelCalls }       = require('./support/index_probe.js');

const FOLDED = 'CONVERT(m.memo USING utf8mb4) COLLATE utf8mb4_general_ci LIKE ?';
const squash = sql => String(sql).replace(/\s+/g, ' ').trim();
const MESSAGE_HIT = 'SELECT b.action_index FROM broadcasts b WHERE b.message LIKE ?';
const MEMO_HIT = 'SELECT b.action_index FROM index_memos m INNER JOIN broadcasts b ON (b.memo_id=m.id) WHERE ' + FOLDED;

function matchingRows(rows, term, limit){
    const prefix = term.toLowerCase();
    return rows.filter(row =>
        String(row.message || '').toLowerCase().startsWith(prefix) ||
        String(row.memo || '').toLowerCase().startsWith(prefix)
    ).sort((a, b) => b.action_index - a.action_index).slice(0, limit);
}

async function searchRows(rows, limit = 10){
    const hits = matchingRows(rows, 'hello', limit);
    const db   = makeDb();
    const stub = sinon.stub(db, 'doQuery').callsFake(withIndexProbe(async (config, query) => {
        if(/COUNT\(\*\)/.test(query))
            return [{ count: /broadcasts b/.test(query) ? Math.min(hits.length, 100) : 0 }];
        if(/\bhits\s+INNER JOIN broadcasts/.test(squash(query)))
            return hits;
        throw new Error('unexpected search statement: ' + squash(query));
    }, { contractFulltext: false, tokenDescription: false }));
    const result = await db.getSearch(makeConfig({
        coin: 'RTEST',
        data: { method: 'getSearch', search: 'hello', type: 'broadcast', sql: { limit } }
    }));
    return { result, calls: panelCalls(stub) };
}

describe('Database#getSearch broadcast panel memo predicate', function(){
    afterEach(() => sinon.restore());

    it('builds two bounded, deduplicating branches for both count and page', async function(){
        const db   = makeDb();
        const stub = sinon.stub(db, 'doQuery').callsFake(withIndexProbe(async (config, query) =>
            /COUNT\(\*\)/.test(query) ? [{ count: 1 }] : [{ message: 'x', memo: 'Hello' }], { tokenDescription: false }));
        await db.getSearch(makeConfig({
            coin: 'RTEST',
            data: { method: 'getSearch', search: 'hello', type: 'broadcast', sql: { limit: 10 } }
        }));
        const calls = panelCalls(stub).filter(call => /broadcasts b/.test(call.args[1]));
        expect(calls).to.have.lengthOf(2);
        expect(squash(calls[0].args[1])).to.equal(
            `SELECT COUNT(*) AS count FROM ((${MESSAGE_HIT} LIMIT 100) UNION (${MEMO_HIT} LIMIT 100) LIMIT 100) bounded_matches`
        );
        expect(squash(calls[1].args[1])).to.equal(
            `SELECT b.message, m.memo, b.action_index, s.status FROM ` +
            `((${MESSAGE_HIT} ORDER BY b.action_index DESC LIMIT 10) UNION ` +
            `(${MEMO_HIT} ORDER BY b.action_index DESC LIMIT 10)) hits ` +
            `INNER JOIN broadcasts b ON (b.action_index=hits.action_index) ` +
            `LEFT JOIN index_memos m ON (m.id=b.memo_id) ` +
            `LEFT JOIN index_statuses s ON (s.id=b.status_id) ` +
            `ORDER BY b.action_index DESC LIMIT 10`
        );
        for(const call of calls)
            expect(call.args[2]).to.deep.equal(['hello%', 'hello%']);
    });
});

describe('Database#getSearch broadcast result parity', function(){
    afterEach(() => sinon.restore());

    for(const scenario of [
        { name: 'message hit', rows: [{ action_index: 11, message: 'Hello message', memo: 'other' }], ids: [11] },
        { name: 'memo hit', rows: [{ action_index: 12, message: 'other', memo: 'hello memo' }], ids: [12] },
        { name: 'both branches', rows: [{ action_index: 13, message: 'hello message', memo: 'hello memo' }], ids: [13] },
        { name: 'folded-case memo hit', rows: [{ action_index: 14, message: 'other', memo: 'HeLLo memo' }], ids: [14] },
        { name: 'no hit', rows: [{ action_index: 15, message: 'other', memo: 'unrelated' }], ids: [] }
    ]){
        it('preserves the old OR results for a ' + scenario.name, async function(){
            const { result, calls } = await searchRows(scenario.rows);
            const [data, , total] = result;
            expect(data.data.map(row => row.action_index)).to.deep.equal(scenario.ids);
            expect(data.totals.broadcasts).to.equal(scenario.ids.length);
            expect(total).to.equal(scenario.ids.length);
            expect(calls.filter(call => /broadcasts b/.test(call.args[1])))
                .to.have.lengthOf(scenario.ids.length ? 2 : 1);
        });
    }

    it('uses the same statement count for two and forty broadcasts', async function(){
        const rowsFor = count => Array.from({ length: count }, (_, i) => ({
            action_index: i + 1,
            message: 'hello ' + i,
            memo: i % 2 ? 'hello memo' : 'other'
        }));
        const small = await searchRows(rowsFor(2), 100);
        sinon.restore();
        const large = await searchRows(rowsFor(40), 100);
        expect(small.calls).to.have.lengthOf(5);
        expect(large.calls).to.have.lengthOf(5);
        expect(small.calls.filter(call => /broadcasts b/.test(call.args[1]))).to.have.lengthOf(2);
        expect(large.calls.filter(call => /broadcasts b/.test(call.args[1]))).to.have.lengthOf(2);
        expect(small.result[2]).to.equal(2);
        expect(large.result[2]).to.equal(40);
    });
});
