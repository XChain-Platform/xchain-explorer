/*********************************************************************
 *
 * Copyright © 2025–2027 Dankest, LLC
 * Based on XChain Platform by Dankest, LLC – https://dankest.llc
 *
 * SPDX-License-Identifier: AGPL-3.0-or-later
 *
 * This file is part of XChain Platform. Licensed under the GNU Affero
 * General Public License v3.0 or later; see LICENSE.md. A commercial
 * license (without AGPL source-disclosure terms) is available -
 * contact legal@dankest.llc.
 *
 **********************************************************************
 *
 * XChain Explorer - one full pass of the icon worker over a real MariaDB
 *
 * Only a real server can say that the worker's statements use an index however
 * many tokens there are, and that its session refuses to write. The outside world
 * is a web server on this machine.
 *
 * Requires the integration MariaDB fixture (127.0.0.1:3307):
 *   npm run test:integration:up
 *
 ********************************************************************/

'use strict';

const fs = require('fs');
const path = require('path');
const mariadb = require('mariadb');
const { expect } = require('chai');
const pre = require('../integration/helpers/fixture-preflight.js');
const { createTestConfigInfo } = require('../integration/helpers/app-setup.js');
const { readOnly } = require('../../src/icons/worker_program.js');
const Database = require('../../src/db/index.js');
const Utility = require('../../src/lib/utility.js');
const sql = require('../../src/db/icon_sql.js');
const { FILE_CARD_QUERY, storedBytesQuery } = require('../../src/db/share_sql.js');
const { Chain } = require('../../src/icons/chain.js');
const { pictureFile, readIndex } = require('../../src/icons/names.js');
const { png } = require('../unit/share/draw/support/pictures.js');
const { HOUR, outsideWorld, workerOver, readPng } = require('../unit/icons/support/world.js');

const connection = pre.conformanceConnection();
const INDEXER = pre.conformanceDatabase('xchain_conformance_icons');
const DECODER = pre.conformanceDatabase('xchain_conformance_icons_raw');
// Only the tables the worker reads: the whole fixture schema takes twenty seconds.
const READ_TABLES = ['tokens', 'index_tickers', 'files', 'gated_files', 'actions', 'transactions', 'index_transactions', 'index_actions', 'index_mime_types', 'index_statuses'];
const SCHEMA = fs.readFileSync(path.join(__dirname, '../integration/fixtures/schema.sql'), 'utf8').replace(/--.*$/gm, '').split(';').map(line => line.trim())
    .filter(line => READ_TABLES.includes((/^CREATE TABLE (\w+)/i.exec(line) || /^CREATE .*INDEX \w+ +on +(\w+)/i.exec(line) || [])[1])).join(';\n') + ';';
const TOKENS = 50000;
// The tables for a FILE in several parts, which the fixture schema does not have.
const PARTS_SQL = `
    CREATE TABLE file_manifests (action_index BIGINT UNSIGNED NOT NULL, source_id BIGINT UNSIGNED NOT NULL, file_hash CHAR(64) NOT NULL, total_parts INT UNSIGNED NOT NULL,
        total_bytes BIGINT UNSIGNED NULL, status_id BIGINT UNSIGNED, UNIQUE INDEX action_index (action_index), INDEX source_hash (source_id, file_hash));
    CREATE TABLE file_parts (action_index BIGINT UNSIGNED NOT NULL, source_id BIGINT UNSIGNED NOT NULL, file_hash CHAR(64) NOT NULL, part_index INT UNSIGNED NOT NULL,
        byte_length INT UNSIGNED NOT NULL, part_digest CHAR(64) NOT NULL, block_index BIGINT UNSIGNED NOT NULL, status_id BIGINT UNSIGNED,
        UNIQUE INDEX action_index (action_index), INDEX source_hash_part_index (source_id, file_hash, part_index));
    CREATE TABLE file_completions (action_index BIGINT UNSIGNED NOT NULL, manifest_action_index BIGINT UNSIGNED NOT NULL, result ENUM('complete','mismatch') NOT NULL,
        block_index BIGINT UNSIGNED NOT NULL, UNIQUE INDEX action_index (action_index), INDEX manifest_action_index (manifest_action_index));`;
const RED = [255, 0, 0, 255];
const BLUE = [0, 0, 255, 255];
const FILE_HASH = 'f1'.repeat(32);

let admin, db, world, setup;
const run = (query, args) => admin.query(query, args);
const marks = () => readIndex(fs.readFileSync(path.join(setup.dir, 'BTC/regtest/index.json'), 'utf8'));
const colour = (tick) => readPng(fs.readFileSync(path.join(setup.dir, pictureFile('BTC/regtest', tick, marks().get(tick))))).at(128, 128);
const describeToken = (tick, words) => run(`UPDATE ${INDEXER}.tokens t INNER JOIN ${INDEXER}.index_tickers i ON (i.id=t.tick_id) SET t.description=? WHERE i.tick=?`, [words, tick]);
const addToken = async (tick, words) => {
    const { insertId } = await run(`INSERT INTO ${INDEXER}.index_tickers (tick) VALUES (?)`, [tick]);
    await run(`INSERT INTO ${INDEXER}.tokens (tick_id, description) VALUES (?, ?)`, [insertId, words]);
};

async function makeTables(){
    admin = mariadb.createPool({ ...connection, connectionLimit: 1, multipleStatements: true, connectTimeout: 8000 });
    for(const name of [INDEXER, DECODER]) await run(`DROP DATABASE IF EXISTS ${name}; CREATE DATABASE ${name}`);
    await run(`USE ${INDEXER}; ${SCHEMA}${PARTS_SQL}`);
    await run(`CREATE TABLE ${DECODER}.transactions LIKE ${INDEXER}.transactions; ALTER TABLE ${DECODER}.transactions ADD raw_data LONGBLOB;
        CREATE TABLE ${DECODER}.index_transactions LIKE ${INDEXER}.index_transactions`);
}

async function fillTables(){
    // Most tokens say nothing or only words, as on the chain.
    await run(`INSERT INTO ${INDEXER}.index_tickers (tick) SELECT CONCAT('T', seq) FROM seq_1_to_${TOKENS};
        INSERT INTO ${INDEXER}.tokens (tick_id, description) SELECT id, IF(id % 3, NULL, CONCAT('words ', id)) FROM ${INDEXER}.index_tickers;
        ANALYZE TABLE ${INDEXER}.tokens, ${INDEXER}.index_tickers`);
    await run(`INSERT INTO ${INDEXER}.index_actions (id, action) VALUES (900, 'FILE');
        INSERT INTO ${INDEXER}.index_mime_types (id, type) VALUES (900, 'image/png');
        INSERT INTO ${INDEXER}.index_transactions (id, hash) VALUES (900, '${FILE_HASH}');
        INSERT INTO ${INDEXER}.transactions (tx_index, block_index, tx_hash_id) VALUES (900, 1, 900);
        INSERT INTO ${INDEXER}.actions (action_index, block_index, tx_index, action_id) VALUES (900, 1, 900, 900);
        INSERT INTO ${INDEXER}.files (action_index, name, type_id) VALUES (900, 'red.png', 900);
        INSERT INTO ${DECODER}.index_transactions (id, hash) VALUES (900, '${FILE_HASH}')`);
    await run(`INSERT INTO ${DECODER}.transactions (tx_index, block_index, tx_hash_id, data, raw_data) VALUES (900, 1, 900, 'FILE|0|red.png|image/png', ?)`, [png(30, 30, () => RED)]);
}

async function makeTokens(){
    world = await outsideWorld({ '/blue.png': png(30, 30, () => BLUE), '/gone.png': 404 });
    world.files['/info.png'] = { name: 'INFO', images: [{ type: 'large', data: world.url('/blue.png') }, { type: 'icon', data_ref: 'action:900' }] };
    await addToken('a/b.%#', world.url('/blue.png'));
    await addToken('GOLD', 'action:900');
    await addToken('gold', world.url('/info.png'));
    await addToken('BROKEN', world.url('/gone.png'));
}

async function openWorker(){
    const info = createTestConfigInfo();
    const config = await info.getConfig();
    const { database } = config.BTC.regtest;
    for(const [kind, name] of [['indexer', INDEXER], ['decoder', DECODER]])
        database[kind] = { db_host: connection.host, db_port: connection.port, user: connection.user, pass: connection.password, name };
    const only = readOnly(info);
    db = new Database({ configInfo: only, util: new Utility(only) });
    await db.init();
    setup = await workerOver(new Chain(db, { restMs: 0 }));
}

async function open(){
    await makeTables();
    await fillTables();
    await makeTokens();
    await openWorker();
}

async function close(){
    if(setup) await setup.worker.stop();
    if(world) await world.close();
    if(db) await db.close();
    for(const name of [INDEXER, DECODER]) await run(`DROP DATABASE IF EXISTS ${name}`);
    await admin.end();
}

// What the server says about one statement.
async function planOf(query, args){
    return (await run(`USE ${INDEXER}; EXPLAIN ${query}`, args))[1];
}

// How many rows one step of the walk touches.
async function reads(after){
    const conn = await admin.getConnection();
    try {
        await conn.query(`USE ${INDEXER}`);
        await conn.query('FLUSH STATUS');
        await conn.query(sql.TOKEN_STEP_QUERY, [after, 1000]);
        return (await conn.query("SHOW SESSION STATUS LIKE 'Handler_read%'")).reduce((sum, row) => sum + Number(row.Value), 0);
    } finally { conn.release(); }
}

describe('icon worker over a real MariaDB', function(){
    this.timeout(120000);
    before(open);
    after(close);

    it('makes the icons, changes nothing in the databases, and fetches nothing twice', async () => {
        const state = async () => JSON.stringify(await run(`CHECKSUM TABLE ${['tokens', 'index_tickers', 'files', 'actions'].map(name => `${INDEXER}.${name}`).join(', ')}, ${DECODER}.transactions`),
            (_, value) => typeof value === 'bigint' ? String(value) : value);
        const before = await state();
        const tables = await run('SELECT COUNT(*) n FROM information_schema.tables WHERE table_schema IN (?, ?)', [INDEXER, DECODER]);
        expect(await setup.worker.round()).to.include({ due: 4, looked: 4, failed: 1, left: 0, icons: 3 });
        expect([...marks().keys()].sort()).to.deep.equal(['GOLD', 'a/b.%#', 'gold']);
        expect(colour('GOLD')).to.deep.equal(RED);
        expect(colour('gold')).to.deep.equal(RED);
        expect(colour('a/b.%#')).to.deep.equal(BLUE);
        expect(await state()).to.equal(before);
        expect(await run('SELECT COUNT(*) n FROM information_schema.tables WHERE table_schema IN (?, ?)', [INDEXER, DECODER])).to.deep.equal(tables);
        world.asked.length = 0;
        expect(await setup.worker.round()).to.include({ looked: 0 });
        expect(world.asked).to.deep.equal([]);
    });

    it('follows what the chain says: changed, new and taken away', async () => {
        await describeToken('GOLD', world.url('/blue.png'));
        await describeToken('gold', 'no picture any more');
        await addToken('NEW', 'action:900');
        expect(await setup.later(HOUR / 4)).to.include({ looked: 2, failed: 0, icons: 3 });
        expect(colour('GOLD')).to.deep.equal(BLUE);
        expect([...marks().keys()].sort()).to.deep.equal(['GOLD', 'NEW', 'a/b.%#']);
    });

    it('cannot write, whoever asks', async () => {
        const conn = await db.getConnection({ coin: 'RBTC', data: {} });
        let error = null;
        try { await conn.query("INSERT INTO index_tickers (tick) VALUES ('X')"); } catch(found){ error = found; } finally { conn.release(); }
        expect(error && error.message).to.match(/read.?only/i);
    });
});

describe('icon worker: its statements on a real MariaDB', function(){
    this.timeout(120000);
    before(open);
    after(close);

    it('uses an index for every statement and never looks at more than one step of tokens', async () => {
        const some = Array.from({ length: 200 }, (_, n) => n * 200 + 1);
        for(const [query, args] of [
            [sql.TOKEN_STEP_QUERY, [0, 1000]], [sql.TOKEN_STEP_QUERY, [TOKENS / 2, 1000]],
            [sql.tickerNamesQuery(200), some], [sql.tokensByNameQuery(200), some.map(n => 'T' + n)],
            [FILE_CARD_QUERY, [900, 513]], [storedBytesQuery(DECODER, 1), [1000, FILE_HASH]]
        ]){
            for(const row of await planOf(query, args)){
                const place = `${row.table} ${row.type} ${row.key} ${row.rows} ${row.Extra} in ${query.slice(0, 60)}`;
                if(!row.table || /^(?:system|const)$/.test(row.type)) continue;
                expect(row.key, place).to.be.a('string');
                expect(row.type, place).to.not.equal('ALL');
                expect(row.Extra || '', place).to.not.match(/filesort|temporary/);
            }
        }
        expect(await reads(0)).to.be.below(1010);
        expect(await reads(TOKENS - 2000)).to.be.below(1010);
    });

    it('walks over all tokens in little time', async () => {
        const started = Date.now();
        let seen = 0;
        for await (const step of new Chain(db, { restMs: 0 }).tokens('RBTC')) seen += step.seen;
        expect(seen).to.equal(TOKENS + 4);
        expect(Date.now() - started).to.be.below(10000);
    });
});
