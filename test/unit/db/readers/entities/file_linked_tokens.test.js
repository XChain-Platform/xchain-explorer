// Copyright © 2025-2026 Dankest, LLC
// SPDX-License-Identifier: AGPL-3.0-or-later

'use strict';

const assert = require('node:assert/strict');
const { DatabaseSync } = require('node:sqlite');
const actions = require('../../../../../src/db/readers/entities/actions.js');
const content = require('../../../../../src/db/readers/action_lists/content.js');
const where = require('../../../../../src/db/query_sql/where_clauses.js');
const { FILE_LINK_LIMIT } = require('../../../../../src/db/readers/action_detail_io/file_links.js');

const config = { coin: 'BTC', data: { search: 773, query: {} } };
const INDEX_ROWS = [{ INDEX_NAME: 'action_index', INDEX_TYPE: 'BTREE', COLUMN_NAME: 'action_index', SEQ_IN_INDEX: 1 }];

function fixture(){
    const sql = new DatabaseSync(':memory:');
    sql.exec(`
        CREATE TABLE mappings_files (action_index INTEGER, type_id INTEGER, id INTEGER);
        CREATE TABLE files (action_index INTEGER PRIMARY KEY, status_id INTEGER, name TEXT, title TEXT,
            type_id INTEGER, memo_id INTEGER);
        CREATE TABLE actions (action_index INTEGER PRIMARY KEY, block_index INTEGER, action_format INTEGER,
            tx_index INTEGER, source_id INTEGER, action_id INTEGER);
        CREATE TABLE blocks (block_index INTEGER PRIMARY KEY, block_time INTEGER);
        CREATE TABLE index_statuses (id INTEGER PRIMARY KEY, status TEXT);
        CREATE TABLE index_tickers (id INTEGER PRIMARY KEY, tick TEXT UNIQUE);
        CREATE TABLE transactions (tx_index INTEGER PRIMARY KEY, source_id INTEGER, tx_hash_id INTEGER);
        CREATE TABLE index_addresses (id INTEGER PRIMARY KEY, address TEXT);
        CREATE TABLE index_memos (id INTEGER PRIMARY KEY, memo TEXT);
        CREATE TABLE index_transactions (id INTEGER PRIMARY KEY, hash TEXT);
        CREATE TABLE index_mime_types (id INTEGER PRIMARY KEY, type TEXT);
        CREATE TABLE index_actions (id INTEGER PRIMARY KEY, action TEXT);
        CREATE TABLE gated_files (action_index INTEGER, gate_ticker TEXT, gate_min_amount TEXT,
            encryption_method INTEGER, key_hash TEXT);
        INSERT INTO files VALUES (773, 1, 'file.txt', NULL, 1, NULL);
        INSERT INTO actions VALUES (773, 100, 0, NULL, NULL, NULL);
        INSERT INTO blocks VALUES (100, 0);
        INSERT INTO index_statuses VALUES (1, 'valid'), (2, 'invalid');
    `);
    const queries = [];
    const cached = { action: 'FILE', action_format: 0, action_index: 773, status: 'valid' };
    const db = {
        util: { isNull: value => value == null },
        getActionType: async () => 'FILE',
        getActionData: async () => cached,
        getCompactActionData: async () => cached,
        doQuery: async (_config, query, args) => {
            queries.push({ query, args });
            if(query.includes('information_schema')) return INDEX_ROWS;
            return sql.prepare(query).all(...args);
        },
    };
    const run = statement => sql.prepare(statement).run();
    function link(id, tick = 'TOKEN' + String(id).padStart(4, '0')){
        sql.prepare('INSERT INTO index_tickers VALUES (?, ?)').run(id, tick);
        sql.prepare('INSERT INTO mappings_files VALUES (773, 1, ?)').run(id);
    }
    const read = async (extra = {}) => (await actions.getAction.call(db, { ...config, ...extra }))[0];
    const ticks = async extra => (await read(extra)).linked_tokens.map(token => token.tick);
    return { sql, db, queries, cached, run, link, read, ticks };
}

// What the token page's Files tab lists for one ticker, through its own query and clause builders.
async function filesTab(f, tick){
    const data = { method: 'getFiles', type: 'token', search: tick, sql: {} };
    const clause = await where.getQueryWhereSql.call(f.db, { coin: 'BTC', data });
    data.sql = { where: { data: clause, offset: '' }, order: 'desc', limit: 100 };
    const [query] = await content.getFiles.call(f.db, { coin: 'BTC', data });
    return f.sql.prepare(query).all(tick).map(row => row.action_index);
}

async function emptySet(f){
    const row = await f.read();
    assert.deepEqual(row.linked_tokens, []);
    assert.equal(row.linked_tokens_more, false);
}

async function tickerAlone(f){
    f.link(1, 'IMITATOR');
    const row = await f.read();
    assert.deepEqual(row.linked_tokens, [{ tick: 'IMITATOR' }]);
    assert.equal(row.linked_tokens_more, false);
    assert.doesNotMatch(f.queries.at(-1).query, /description|\btokens\b/);
}

async function distinctAndSorted(f){
    f.link(1, 'ZEBRA');
    f.link(2, 'APPLE');
    f.link(3, 'MANGO');
    f.run('INSERT INTO mappings_files VALUES (773, 1, 2)');
    assert.deepEqual(await f.ticks(), ['APPLE', 'MANGO', 'ZEBRA']);
}

async function cappedSet(f){
    for(let id = FILE_LINK_LIMIT; id >= 1; id--) f.link(id);
    assert.equal((await f.read()).linked_tokens_more, false);
    f.link(FILE_LINK_LIMIT + 1);
    const row = await f.read();
    assert.equal(row.linked_tokens.length, FILE_LINK_LIMIT);
    assert.equal(row.linked_tokens_more, true);
    assert.equal(row.linked_tokens[0].tick, 'TOKEN0001');
    assert.equal(row.linked_tokens.at(-1).tick, 'TOKEN0010');
}

async function validTokenMappingsOnly(f){
    f.link(1);
    f.run('UPDATE files SET status_id=2');
    assert.deepEqual(await f.ticks(), []);
    f.run('UPDATE files SET status_id=1');
    f.run('UPDATE mappings_files SET type_id=2');
    assert.deepEqual(await f.ticks(), []);
    f.run('UPDATE mappings_files SET type_id=1, action_index=774');
    assert.deepEqual(await f.ticks(), []);
}

async function sameOnEveryCoin(f){
    f.link(1);
    for(const coin of ['BTC', 'TBTC', 'RBTC', 'TLTC', 'RDOGE']){
        assert.deepEqual(await f.ticks({ coin }), ['TOKEN0001']);
        assert.deepEqual(f.queries.at(-1).args, [773]);
    }
}

async function agreesWithFilesTab(f){
    const agree = async names => {
        const listed = await f.ticks();
        for(const tick of names){
            assert.equal((await filesTab(f, tick)).includes(773), listed.includes(tick), tick);
        }
        return listed;
    };
    f.link(1, 'LINKED');
    f.link(2, 'BUSY');
    f.link(3, 'DROPPED');
    f.run("INSERT INTO index_tickers VALUES (4, 'NEVER')");
    for(let file = 900; file < 911; file++){
        f.run(`INSERT INTO files VALUES (${file}, 1, 'n.txt', NULL, 1, NULL)`);
        f.run(`INSERT INTO actions VALUES (${file}, 100, 0, NULL, NULL, NULL)`);
        f.run(`INSERT INTO mappings_files VALUES (${file}, 1, 2)`);
    }
    const names = ['LINKED', 'BUSY', 'DROPPED', 'NEVER'];
    assert.deepEqual(await agree(names), ['BUSY', 'DROPPED', 'LINKED']);
    f.run('DELETE FROM mappings_files WHERE action_index=773 AND id=3');
    assert.deepEqual(await agree(names), ['BUSY', 'LINKED']);
}

async function constantReadCount(){
    const counts = [];
    for(const total of [1, 1000]){
        const one = fixture();
        for(let id = 1; id <= total; id++) one.link(id);
        await one.read();
        const cold = one.queries.length;
        await one.read();
        counts.push([cold, one.queries.length - cold]);
        one.sql.close();
    }
    assert.deepEqual(counts, [[2, 1], [2, 1]]);
}

async function missingTableOrIndex(){
    for(const rows of [[], [{ ...INDEX_ROWS[0], COLUMN_NAME: 'id' }]]){
        const one = fixture();
        one.db.doQuery = async (_config, query) => {
            assert.match(query, /information_schema\.STATISTICS/);
            return rows;
        };
        const row = await one.read();
        assert.equal(Object.hasOwn(row, 'linked_tokens'), false);
        assert.equal(Object.hasOwn(row, 'linked_tokens_more'), false);
        one.sql.close();
    }
}

async function missingJoinedTable(f){
    for(const cause of [{ errno: 1146 }, { code: 'ER_NO_SUCH_TABLE' }]){
        f.db.doQuery = async (_config, query) => {
            if(query.includes('information_schema')) return INDEX_ROWS;
            throw Object.assign(new Error('query failed'), { cause });
        };
        const row = await f.read();
        assert.equal(Object.hasOwn(row, 'linked_tokens'), false);
        assert.equal(Object.hasOwn(row, 'linked_tokens_more'), false);
    }
}

async function otherFailures(f){
    f.db.doQuery = async () => { throw new Error('connection unavailable'); };
    await assert.rejects(f.read(), /connection unavailable/);
}

async function freshReadBesideCache(f){
    f.link(1);
    assert.deepEqual(await f.ticks(), ['TOKEN0001']);
    f.run('DELETE FROM mappings_files');
    assert.deepEqual(await f.ticks(), []);
    assert.equal(Object.hasOwn(f.cached, 'linked_tokens'), false);
    f.link(2);
    assert.deepEqual(await f.ticks(), ['TOKEN0002']);
}

async function compactRead(f){
    f.link(1);
    const row = await f.read({ data: { ...config.data, query: { view: 'summary' } } });
    assert.equal(row.linked_tokens.length, 1);
}

async function untouchedViews(f){
    f.db.getActionRowsData = f.db.getActionPayloadData = async () => f.cached;
    for(const view of ['rows', 'payload']){
        assert.equal(await f.read({ data: { ...config.data, query: { view } } }), f.cached);
    }
    for(const changed of [{ action: 'SEND' }, { action_format: 2 }, { file_part: { manifest_action_index: 7 } }]){
        const original = { ...f.cached };
        Object.assign(f.cached, changed);
        assert.equal(await f.read(), f.cached);
        delete f.cached.file_part;
        Object.assign(f.cached, original);
    }
    assert.equal(f.queries.length, 0);
}

describe('FILE detail linked tokens', function(){
    let f;
    beforeEach(() => { f = fixture(); });
    afterEach(() => { f.sql.close(); });

    it('answers an empty set when no token links the file', () => emptySet(f));
    it('answers the ticker alone, never a name the token gives itself', () => tickerAlone(f));
    it('answers distinct tickers sorted by ticker', () => distinctAndSorted(f));
    it('caps the set at the token file cap and flags more only above it', () => cappedSet(f));
    it('excludes invalid files, other mapping kinds and mappings of other files', () => validTokenMappingsOnly(f));
    it('answers the same under mainnet, testnet and regtest coin names', () => sameOnEveryCoin(f));
    it('agrees with the token page Files tab on the same data', () => agreesWithFilesTab(f));
    it('reads the same number of times at 1 and 1,000 tokens', () => constantReadCount());
    it('omits the fields without an error when the table or its index is missing', () => missingTableOrIndex());
    it('omits the fields without an error when a joined table is missing', () => missingJoinedTable(f));
    it('rethrows other database failures', () => otherFailures(f));
    it('reflects a changed mapping on the next read without mutating the shared cached FILE', () => freshReadBesideCache(f));
    it('adds the fields to the compact detail read', () => compactRead(f));
    it('leaves payloads, rows, file parts and other actions unchanged without extra queries', () => untouchedViews(f));
});
