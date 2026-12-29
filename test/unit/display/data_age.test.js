/*********************************************************************
 *
 * Copyright © 2025–2026 Dankest, LLC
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
 * XChain Explorer - the display-only setting and the data age behind it
 *
 ********************************************************************/

'use strict';

const { expect } = require('chai');
const { isDisplayOnly, maxDataAgeSeconds, replicationConnection } = require('../../../src/display/mode.js');
const { DataAge } = require('../../../src/display/data_age.js');
const { doQuery } = require('../../../src/db/connection.js');
const Utility     = require('../../../src/lib/utility.js');

const row = (over) => Object.assign({
    Connection_name: '', Master_Log_File: 'bin.1', Read_Master_Log_Pos: 100, Slave_received_heartbeats: 0n,
    Slave_heartbeat_period: 5, Slave_IO_Running: 'Yes', Slave_SQL_Running: 'Yes', Seconds_Behind_Master: 0n
}, over);

// A copy whose clock and replication status the test sets by hand.
function copy(options = {}){
    const state = { now: 1000000, rows: [row()], error: null, queries: [], earlier: true };
    const db = {
        configInfo: { env: options.env || {}, getConfig: async () => options.config || {} },
        checkpointDb: options.checkpointDb, decoderDb: options.decoderDb,
        pools: options.pools || { BTC: { config: { host: 'a', port: 1 } }, LTC: { config: { host: 'a', port: 1 } } },
        decoderPools: options.decoderPools || {}, baseCoin: { BTC: 'BTC', LTC: 'LTC', TBTC: 'BTC' },
        doQuery: async (config, sql, args, pool) => {
            state.queries.push({ coin: config.coin, sql, pool });
            if(state.error) throw state.error;
            const rows = await (typeof state.rows === 'function' ? state.rows(pool, sql) : state.rows);
            return state.earlier ? rows.map((r) => ({ ...r, Master_Log_File: 'bin.0' })) : rows;
        }
    };
    const age = new DataAge(db, { now: () => state.now, intervalMs: 5000, ...options.age });
    // One earlier reading with another log file, so that the next one hears the master.
    const hear = async () => { await age.sample(); state.earlier = false; state.queries.length = 0; };
    const at = async (seconds, rows) => {
        state.now += seconds * 1000;
        if(rows !== undefined) state.rows = rows;
        if(state.earlier) await hear();
        await age.sample();
        return age.health();
    };
    return { state, age, at, db };
}

describe('EXPLORER_DISPLAY_ONLY', function () {
    it('is off when unset, empty, 0 or false, and on for 1 or true', function () {
        for(const env of [undefined, {}, { EXPLORER_DISPLAY_ONLY: '' }, { EXPLORER_DISPLAY_ONLY: '0' }, { EXPLORER_DISPLAY_ONLY: 'false' }])
            expect(isDisplayOnly(env)).to.equal(false);
        for(const value of ['1', 'true', ' TRUE ']) expect(isDisplayOnly({ EXPLORER_DISPLAY_ONLY: value })).to.equal(true);
    });

    it('refuses any other value instead of guessing which kind of copy to be', function () {
        for(const value of ['yes', 'on', '2', 'ture'])
            expect(() => isDisplayOnly({ EXPLORER_DISPLAY_ONLY: value }), value).to.throw(/EXPLORER_DISPLAY_ONLY/);
    });

    it('reads the age limit, defaults it to 60 and refuses a malformed one', function () {
        expect(maxDataAgeSeconds({})).to.equal(60);
        expect(maxDataAgeSeconds({ EXPLORER_DISPLAY_MAX_DATA_AGE_S: '20' })).to.equal(20);
        for(const value of ['0', '-1', '1.5', '30s', '19'])
            expect(() => maxDataAgeSeconds({ EXPLORER_DISPLAY_MAX_DATA_AGE_S: value }), value).to.throw(/MAX_DATA_AGE/);
    });

    it('names the replication connection without regard to case, by default the unnamed one', function () {
        expect(replicationConnection({})).to.equal('');
        expect(replicationConnection({ EXPLORER_DISPLAY_REPLICATION_CONNECTION: ' Chain ' })).to.equal('chain');
    });
});

describe('the data age of a display-only copy', function () {
    it('is not healthy before the first reading', function () {
        expect(copy().age.health().healthy).to.equal(false);
    });

    it('stays healthy while an idle master only sends heartbeats', async function () {
        const c = copy();
        let verdict;
        for(let i = 0; i < 60; i++) verdict = await c.at(5, [row({ Slave_received_heartbeats: BigInt(i) })]);
        expect(verdict).to.deep.equal({ healthy: true, fields: { copy: 'display-only', data_age_seconds: 0, max_data_age_seconds: 60 } });
    });

    it('reports the lag of a replica that is behind, and fails it past the limit', async function () {
        const c = copy();
        const near = await c.at(5, [row({ Seconds_Behind_Master: 60n })]);
        expect([near.healthy, near.fields.data_age_seconds]).to.deep.equal([true, 60]);
        const past = await c.at(5, [row({ Seconds_Behind_Master: 61n })]);
        expect([past.healthy, past.fields.data_age_seconds, past.fields.reason]).to.deep.equal([false, 61, 'DATA_TOO_OLD']);
    });

    for(const [name, stopped] of [
        ['receiving', { Slave_IO_Running: 'No', Seconds_Behind_Master: null }],
        ['applying', { Slave_SQL_Running: 'No', Seconds_Behind_Master: null }],
        ['reaching the master', { Slave_IO_Running: 'Connecting', Seconds_Behind_Master: null }]
    ]) it('ages from the last complete moment once the replica stops ' + name, async function () {
        const c = copy();
        await c.at(0);
        expect((await c.at(60, [row(stopped)])).healthy).to.equal(true);
        const past = await c.at(5, [row(stopped)]);
        expect([past.healthy, past.fields.data_age_seconds, past.fields.reason]).to.deep.equal([false, 65, 'DATA_TOO_OLD']);
        expect((await c.at(5, [row({ Read_Master_Log_Pos: 900 })])).healthy).to.equal(true);
    });

    it('ages from the last contact while a silent master still reads as 0 seconds behind', async function () {
        const c = copy();
        await c.at(0);
        for(let i = 0; i < 12; i++) await c.at(5);
        expect(c.age.health().fields.data_age_seconds).to.equal(60);
        expect((await c.at(5)).fields).to.include({ data_age_seconds: 65, reason: 'DATA_TOO_OLD' });
    });
});

describe('a display-only copy that cannot vouch for its data', function () {
    it('is not healthy when replication was already stopped at the start', async function () {
        const verdict = await copy().at(5, [row({ Slave_IO_Running: 'No', Seconds_Behind_Master: null })]);
        expect(verdict.fields).to.include({ data_age_seconds: null, reason: 'REPLICATION_NOT_RUNNING' });
        expect(verdict.healthy).to.equal(false);
    });

    it('is not healthy on a server that is no replica', async function () {
        const verdict = await copy().at(5, []);
        expect(verdict).to.deep.equal({ healthy: false, fields: { copy: 'display-only', data_age_seconds: null, max_data_age_seconds: 60, reason: 'NOT_A_REPLICA' } });
    });

    it('names a missing grant, and an unreachable database after three missed readings', async function () {
        const c = copy();
        await c.at(0);
        c.state.error = new Error('SQL query failed: Access denied; you need (at least one of) the SLAVE MONITOR privilege(s)');
        expect((await c.at(5)).fields.reason).to.equal('REPLICATION_STATE_NOT_READABLE');
        c.state.error = new Error('Database connection unavailable');
        expect((await c.at(5)).healthy).to.equal(true);
        expect((await c.at(6)).fields.reason).to.equal('DATABASE_UNREACHABLE');
    });

    it('takes the oldest server and asks each for its status once', async function () {
        const dedicated = {};
        const c = copy({
            pools: { BTC: { config: { host: 'a', port: 1 } }, TBTC: { config: { host: 'a', port: 1 } } },
            decoderPools: { BTC: {}, TBTC: dedicated },
            config: { BTC: {
                mainnet: { database: { decoder: { host: 'a', port: 1 } } },
                testnet: { database: { decoder: { db_host: 'b', db_port: 1 } } }
            } }
        });
        const verdict = await c.at(5, (pool) => pool === dedicated
            ? [row({ Seconds_Behind_Master: 40n })] : [row()]);
        expect(verdict.fields.data_age_seconds).to.equal(40);
        expect(c.state.queries.filter((q) => q.sql.startsWith('SHOW')).map((q) => q.pool)).to.deep.equal([null, dedicated]);
    });

    it('keeps its age when the clock it reads is set back', async function () {
        const c = copy();
        await c.at(0);
        c.state.error = new Error('Database connection unavailable');
        expect((await c.at(65)).healthy).to.equal(false);
        expect((await c.at(-3600)).fields.reason).to.equal('DATABASE_UNREACHABLE');
    });
});

describe('the replication connection a display-only copy needs', function () {
    const env = { EXPLORER_DISPLAY_REPLICATION_CONNECTION: 'chain' };
    const chain = (over) => row({ Connection_name: 'Chain', ...over });
    const other = (over) => row({ Connection_name: 'other', ...over });

    it('is judged alone: a stopped, late or silent other one has no influence', async function () {
        const c = copy({ env });
        for(const over of [{ Slave_IO_Running: 'No', Seconds_Behind_Master: null }, { Seconds_Behind_Master: 9999n }, { Slave_heartbeat_period: 0 }]){
            const verdict = await c.at(5, [other(over), chain({ Read_Master_Log_Pos: c.state.now })]);
            expect([verdict.healthy, verdict.fields.data_age_seconds]).to.deep.equal([true, 0]);
        }
    });

    it('fails at once when it is gone, however well the other one runs', async function () {
        const c = copy({ env });
        expect((await c.at(0, [chain(), other()])).healthy).to.equal(true);
        const verdict = await c.at(5, [other({ Slave_received_heartbeats: 1n })]);
        expect([verdict.healthy, verdict.fields.reason, verdict.fields.data_age_seconds]).to.deep.equal([false, 'REPLICATION_CONNECTION_MISSING', null]);
    });

    it('ages past the limit when it stops', async function () {
        const c = copy({ env });
        await c.at(0, [chain(), other()]);
        const verdict = await c.at(61, [chain({ Slave_SQL_Running: 'No', Seconds_Behind_Master: null }), other({ Slave_received_heartbeats: 1n })]);
        expect(verdict.fields).to.include({ data_age_seconds: 61, reason: 'DATA_TOO_OLD' });
    });

    it('needs a heartbeat that shows silence within the limit, and names the longest one', async function () {
        for(const [period, limit, reason, longest] of [[30, '60', undefined, undefined], [45, '60', undefined, undefined], [46, '60', 'HEARTBEAT_TOO_SLOW', 45],
            [106, '120', 'HEARTBEAT_TOO_SLOW', 105], [0, '60', 'HEARTBEAT_OFF', 45], [null, '60', 'HEARTBEAT_OFF', 45]]){
            const c = copy({ env: { ...env, EXPLORER_DISPLAY_MAX_DATA_AGE_S: limit } });
            const { fields } = await c.at(0, [chain({ Slave_heartbeat_period: period })]);
            expect([fields.reason, fields.max_heartbeat_period_seconds], String(period)).to.deep.equal([reason, longest]);
        }
    });

    it('shows a silent master in time with the longest allowed heartbeat', async function () {
        const c = copy({ env });
        await c.at(0, [chain({ Slave_heartbeat_period: 45 })]);
        for(let s = 5; s <= 60; s += 5) await c.at(5);
        expect(c.age.health().fields.data_age_seconds).to.equal(60);
        expect((await c.at(5)).healthy).to.equal(false);
    });

    it('must replicate every database the pages read, where a filter is set', async function () {
        const pools = { BTC: { config: { host: 'a', port: 1, database: 'Indexer' } } };
        const c = copy({ env, pools, decoderDb: { BTC: 'Decoder' }, checkpointDb: { BTC: { name: 'Hub' } } });
        expect((await c.at(0, [chain({ Replicate_Do_DB: 'Indexer,Decoder,Hub' })])).healthy).to.equal(true);
        expect((await c.at(5, [chain({ Replicate_Do_DB: 'Indexer,Decoder' })])).fields.reason).to.equal('DATABASE_NOT_REPLICATED');
        expect((await c.at(5, [chain({ Replicate_Do_DB: '' })])).healthy).to.equal(true);
    });
});

// One copy that reads every kind of database, and the statement each one gets.
const pools = { BTC: { config: { host: 'a', port: 1, user: 'u', password: 'p', database: 'Indexer' } } };
const all = { pools, decoderDb: { BTC: 'Decoder' }, checkpointDb: { BTC: { name: 'Hub', validatorsName: 'Validators', telemetryName: 'Telemetry' } } };
const SQL = {
    Indexer: 'SELECT 1 FROM `Indexer`.blocks LIMIT 1', Decoder: 'SELECT 1 FROM `Decoder`.blocks LIMIT 1',
    Hub: 'SELECT EXISTS(SELECT 1 FROM `Hub`.state_checkpoints) OR EXISTS(SELECT 1 FROM `Hub`.price_snapshots) AS filled',
    Validators: 'SELECT 1 FROM `Validators`.validators LIMIT 1', Telemetry: 'SELECT 1 FROM `Telemetry`.telemetry_pings LIMIT 1'
};

describe('the databases a display-only copy reads', function () {
    it('are each read once a pass, and a health answer reads nothing', async function () {
        const c = copy({ ...all, pools: { BTC: pools.BTC, LTC: pools.BTC } });
        await c.at(0);
        expect(c.state.queries.map((q) => q.sql)).to.have.members(['SHOW ALL SLAVES STATUS', ...Object.values(SQL)]);
        for(let i = 0; i < 20; i++) c.age.health();
        expect(c.state.queries).to.have.length(6);
    });

    for(const name of Object.keys(SQL)) it('take the copy out when ' + name + ' cannot be read, but not for a hiccup', async function () {
        const c = copy(all);
        let broken = false;
        const rows = (pool, sql) => { if(broken && sql === SQL[name]) throw new Error('SELECT command denied'); return [row({ Slave_received_heartbeats: c.state.now })]; };
        expect((await c.at(0, rows)).healthy).to.equal(true);
        broken = true;
        for(let i = 0; i < 3; i++) expect((await c.at(5)).healthy).to.equal(true);
        expect((await c.at(5)).fields.reason).to.equal('DATABASE_NOT_READABLE');
        broken = false;
        expect((await c.at(5)).healthy).to.equal(true);
    });

    it('are read side by side: one that never answers delays no other', async function () {
        const c = copy({ ...all, age: { intervalMs: 50 } });
        await c.at(0);
        c.state.queries.length = 0;
        c.state.rows = (pool, sql) => sql === SQL.Decoder ? new Promise(() => {}) : [row()];
        const pass = c.at(0);
        await new Promise(setImmediate);
        expect(c.state.queries, 'all asked before the stuck one ends').to.have.length(6);
        await pass;
        const read = [...c.age.records].filter(([, r]) => !r.failing).map(([name]) => name.split(' ')[0]);
        expect(read).to.have.members(['replication', 'indexer', 'hub', 'validators', 'telemetry']);
    });
});

describe('the readings of a display-only copy', function () {
    it('are read over connections of their own, with the account that serves them', async function () {
        const opened = [], closed = [];
        const createPool = (config) => { const pool = { config, end: async () => { closed.push(pool); } }; opened.push(pool); return pool; };
        const c = copy({ ...all, age: { createPool }, decoderPools: { BTC: {} },
            config: { BTC: { mainnet: { database: { decoder: { host: 'a', port: 1, user: 'd', pass: 'q' } } } } } });
        await c.at(0);
        await c.at(5);
        expect(opened.map((p) => [p.config.user, p.config.password])).to.deep.equal([['u', 'p'], ['d', 'q']]);
        for(const query of c.state.queries) expect(query.pool, query.sql).to.equal(opened[query.sql === SQL.Decoder ? 1 : 0]);
        expect(opened[0].config).to.include({ connectionLimit: 4, queryTimeout: 4000, initSql: 'SET SESSION tx_read_only=1' });
        await c.age.stop();
        expect(closed).to.have.members(opened);
    });

    it('call for action on every pass while the copy is not healthy, and never while it is', async function () {
        const c = copy(all);
        let calls = 0;
        await c.at(0);
        c.age.whileUnhealthy = () => { calls++; };
        await c.at(0);
        expect(calls).to.equal(0);
        await c.at(5, []);
        await c.at(5, []);
        expect(calls).to.equal(2);
    });
});

describe('what a display-only copy does not take on trust', function () {
    it('a first status row: it waits until the master is heard, also after a restart in a silence', async function () {
        const c = copy({ age: { intervalMs: 5000 } });
        c.state.earlier = false;
        for(let i = 0; i < 3; i++)
            expect((await c.at(5)).fields).to.include({ reason: 'MASTER_NOT_HEARD_YET', data_age_seconds: null });
        expect((await c.at(5, [row({ Slave_received_heartbeats: 1n })])).healthy).to.equal(true);
        expect((await c.at(5)).healthy, 'stays heard').to.equal(true);
    });

    it('an empty mirror: it is out until the mirror holds rows, and not again while it is rebuilt', async function () {
        const c = copy({ pools, checkpointDb: { BTC: { name: 'Hub', selfSync: true } } });
        const mirror = (filled) => (pool, sql) => sql === SQL.Hub ? [{ filled }] : [row()];
        expect((await c.at(0, mirror(0))).fields.reason).to.equal('MIRROR_EMPTY');
        expect((await c.at(5, mirror(1n))).healthy).to.equal(true);
        expect((await c.at(5, mirror(0))).healthy).to.equal(true);
    });

    it('a pool that fails: no reading moves on to the serving account', async function () {
        const asked = [];
        const answers = (name) => ({ getConnection: async () => { asked.push(name); if(name === 'own') throw new Error('rejected'); return { query: async () => [], release(){} }; } });
        const db = { configInfo: { env: {} }, util: new Utility({}), decoderPools: { BTC: answers('serving') }, pools: {} };
        db.util.sleep = async () => {};
        const read = (options) => doQuery.call(db, { coin: 'BTC' }, 'SELECT 1', [], answers('own'), options).then(() => 'read', () => 'failed');
        expect(await read({ pinPool: true })).to.equal('failed');
        expect(asked).to.not.include('serving');
        expect(await read({}), 'every other caller still moves on').to.equal('read');
    });

    it('its own pool to be kept: every reading asks for it', async function () {
        const c = copy(all), seen = [], plain = c.db.doQuery;
        c.db.doQuery = (config, sql, args, pool, options) => { seen.push(options.pinPool); return plain(config, sql, args, pool); };
        await c.at(0);
        expect(new Set(seen)).to.deep.equal(new Set([true]));
    });

    for(const [filter, value, healthy] of [
        ['Replicate_Do_DB', 'Indexer', true], ['Replicate_Do_DB', 'Other', false],
        ['Replicate_Ignore_DB', 'Other, Indexer', false], ['Replicate_Ignore_DB', 'Other', true],
        ['Replicate_Ignore_Table', 'Indexer.actions', false], ['Replicate_Ignore_Table', 'mysql.user', true],
        ['Replicate_Ignore_Table', 'Indexer.configs', true], ['Replicate_Ignore_Table', 'Other.configs,Indexer.configs', true],
        ['Replicate_Ignore_Table', 'Indexer.configs,Indexer.blocks', false], ['Replicate_Ignore_Table', 'Indexer.configs2', false],
        ['Replicate_Ignore_Table', 'Indexer.toString', false], ['Replicate_Wild_Ignore_Table', 'Indexer.configs', false],
        ['Replicate_Wild_Ignore_Table', 'Ind%.act%', false], ['Replicate_Wild_Ignore_Table', 'mysql.%', true],
        ['Replicate_Wild_Ignore_Table', 'Indexe_.%', false], ['Replicate_Wild_Ignore_Table', 'Indexe\\_.%', true],
        ['Replicate_Do_Table', 'Indexer.blocks', false], ['Replicate_Wild_Do_Table', 'Indexer.a%', false],
        ['Replicate_Wild_Do_Table', 'Indexer.%', true], ['Replicate_Wild_Do_Table', 'Other.%', false]
    ]) it('a filter: ' + filter + ' = ' + value + (healthy ? ' keeps' : ' takes') + ' its database', async function () {
        const { fields } = await copy({ pools }).at(0, [row({ [filter]: value })]);
        expect(fields.reason).to.equal(healthy ? undefined : 'DATABASE_NOT_REPLICATED');
    });
});
