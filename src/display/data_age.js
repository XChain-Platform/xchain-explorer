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
 * XChain Explorer - how old a display-only copy's data is
 *
 * Judges the copy from its last readings (readings.js): the replication connection
 * that feeds it, named by EXPLORER_DISPLAY_REPLICATION_CONNECTION, and one read of
 * every database the pages use. Other replication connections have no influence.
 * The block time cannot stand in for this: a quiet chain is not a stopped copy.
 *
 * Seconds_Behind_Master alone reads 0 while the master is silent, until the
 * replica's network timeout. Events and heartbeats received count as contact,
 * and a connection without contact past its heartbeat period ages from the last
 * one. A heartbeat period that would show silence only past the age limit, or
 * never, is therefore refused.
 *
 * Unknown is never healthy: a server that is no replica, or whose state cannot
 * be read, has no data age. Reading it takes the SLAVE MONITOR grant. Nor does the
 * first status row give one: it may be the last before a silence, so the copy waits
 * until it has heard the master once itself.
 *
 ********************************************************************/

'use strict';

const { maxDataAgeSeconds, replicationConnection } = require('./mode.js');
const { listReadings, ReadingPools } = require('./readings.js');
const { leavesOut } = require('./filters.js');
const { getLogger } = require('../observability');
const log = getLogger();

const SAMPLE_INTERVAL_MS = 5000;
// The part of the interval one reading may take, so a slow database never delays the next pass.
const READING_SHARE = 0.8;
// Readings missed in a row before a database counts as lost: one hiccup is not enough.
const MISSED_SAMPLES = 3;

function numberOrNull(value){
    if(value === null || value === undefined || value === '') return null;
    const n = Number(value);
    return Number.isFinite(n) ? n : null;
}

// Settle within the limit, on a timer that no correction of the system clock moves.
function within(work, ms){
    let timer;
    const late = new Promise((_, reject) => {
        timer = setTimeout(() => reject(new Error('no answer within ' + ms + ' ms')), ms);
    });
    return Promise.race([work, late]).finally(() => clearTimeout(timer));
}

// Silence shows one period after the last contact; allow for the readings around it.
const silenceMs = (heartbeatMs, intervalMs) => heartbeatMs + 2 * intervalMs;

/**
 * Advance the connection's record with a fresh status row.
 *
 * @param {object|undefined} previous the connection's record so far
 * @param {object} row one SHOW ALL SLAVES STATUS row
 * @param {number} now steady-clock ms at which the reading began
 * @param {number} intervalMs time between readings
 * @returns {{contactKey: string, contactAt: number, completeTo: number|null, heartbeatS: number, heard: boolean, waiting: boolean, row: object}}
 */
function advanceChannel(previous, row, now, intervalMs){
    const contactKey = [row.Master_Log_File, row.Read_Master_Log_Pos, row.Slave_received_heartbeats].join('|');
    const contactAt  = previous && previous.contactKey === contactKey ? previous.contactAt : now;
    const heard      = Boolean(previous) && (previous.heard || previous.contactKey !== contactKey);
    const behind     = numberOrNull(row.Seconds_Behind_Master);
    const heartbeatS = numberOrNull(row.Slave_heartbeat_period) || 0;
    const record     = { contactKey, contactAt, completeTo: previous ? previous.completeTo : null, heartbeatS, heard, waiting: false, row };
    if(row.Slave_IO_Running !== 'Yes' || row.Slave_SQL_Running !== 'Yes' || behind === null) return record;
    if(!heard) return { ...record, waiting: true };
    const quietMs = now - contactAt;
    const silent  = quietMs > silenceMs(heartbeatS * 1000, intervalMs);
    record.completeTo = now - behind * 1000 - (silent ? quietMs : 0);
    return record;
}

class DataAge {

    /**
     * @param {object} db the explorer's database instance
     * @param {object} [options] intervalMs and now (a clock in ms) for tests;
     *        createPool opens the readings' own connections, without it they use the serving pools
     */
    constructor(db, options = {}){
        const env       = db.configInfo && db.configInfo.env;
        const clock     = options.now || (() => performance.now());
        let latest      = -Infinity;
        this.db         = db;
        this.intervalMs = options.intervalMs || SAMPLE_INTERVAL_MS;
        // Never back: a reading once too old stays too old until a new one succeeds.
        this.now        = () => (latest = Math.max(latest, clock()));
        this.maxAgeS    = maxDataAgeSeconds(env);
        this.connection = replicationConnection(env);
        // The longest heartbeat period whose silence still shows within the age limit.
        this.maxHeartbeatS = this.maxAgeS - 3 * this.intervalMs / 1000;
        this.readingMs  = READING_SHARE * this.intervalMs;
        this.pools      = options.createPool ? new ReadingPools(options.createPool, this.readingMs) : null;
        this.records    = new Map();   // reading name -> { at, failing, server, schema, replication, filled }
        this.timer      = null;
        this.sampling   = null;
        this.lastState  = null;
        this.whileUnhealthy = null;
    }

    async start(){
        if(this.timer) return;
        this.timer = setInterval(() => { this.noteState(); this.sample(); }, this.intervalMs);
        if(typeof this.timer.unref === 'function') this.timer.unref();
        await this.sample();
    }

    async stop(){
        clearInterval(this.timer);
        this.timer = null;
        if(this.pools) await this.pools.close();
    }

    // Take every reading once; a pass still running is shared, never doubled.
    sample(){
        if(!this.sampling)
            this.sampling = this.samplePass().catch((err) => {
                log.warn('DISPLAY_DATA_AGE_READ_FAILED', { err: err && err.message ? err.message : err });
            }).finally(() => {
                this.sampling = null;
                this.noteState();
            });
        return this.sampling;
    }

    async samplePass(){
        const readings = await listReadings(this.db);
        for(const name of this.records.keys())
            if(!readings.has(name)) this.records.delete(name);
        await Promise.all([...readings].map(([name, reading]) => this.take(name, reading)));
    }

    // One reading. A failed one leaves the record as it was, so it ages.
    async take(name, reading){
        const replication = name.startsWith('replication ');
        const record = this.records.get(name) || { at: null, failing: false, server: reading.server,
            schema: reading.schema, replication: null, filled: !name.startsWith('mirror ') };
        this.records.set(name, record);
        const now  = this.now();
        const pool = this.pools && reading.account.host ? this.pools.forAccount(reading.account) : reading.pool;
        try {
            const rows = await within(this.db.doQuery({ coin: reading.coin, data: {} }, reading.sql, [], pool,
                { suppressErrorLog: true, timeoutMs: this.readingMs, pinPool: true }), this.readingMs);
            if(replication) record.replication = this.advance(record.replication, rows || [], now);
            // Latched like the mirror view: a mirror once filled keeps serving while it is rebuilt.
            if(!record.filled) record.filled = Number(rows && rows[0] && rows[0].filled) === 1;
            record.at = now;
            record.failing = false;
        } catch(err){
            const message = String(err && err.message);
            if(replication) record.replication = { ...record.replication, unreadable: /SLAVE MONITOR|REPLICA MONITOR/.test(message) };
            if(!record.failing) log.warn('DISPLAY_READING_FAILED', { reading: name, err: message });
            record.failing = true;
        }
    }

    // The state of the connection that feeds this explorer, among all of one server.
    advance(previous, rows, now){
        const row = rows.find((r) => String(r.Connection_name || '').toLowerCase() === this.connection);
        const channel = previous && previous.channel;
        return { replica: rows.length > 0, channel: row ? advanceChannel(channel, row, now, this.intervalMs) : null };
    }

    // The first reason this copy cannot vouch for its data, or null.
    fault(now){
        const records  = [...this.records.values()];
        const servers  = records.filter((r) => r.replication);
        const lost     = (r) => r.at === null || now - r.at > MISSED_SAMPLES * this.intervalMs;
        const channels = servers.map((r) => r.replication.channel);
        if(servers.some((r) => r.replication.unreadable)) return 'REPLICATION_STATE_NOT_READABLE';
        if(!servers.length || servers.some(lost)) return 'DATABASE_UNREACHABLE';
        if(servers.some((r) => !r.replication.replica)) return 'NOT_A_REPLICA';
        if(channels.some((c) => !c)) return 'REPLICATION_CONNECTION_MISSING';
        if(channels.some((c) => c.heartbeatS <= 0)) return 'HEARTBEAT_OFF';
        if(channels.some((c) => c.heartbeatS > this.maxHeartbeatS)) return 'HEARTBEAT_TOO_SLOW';
        if(records.some(lost)) return 'DATABASE_NOT_READABLE';
        if(servers.some((s) => records.some((r) => this.leftOut(r, s)))) return 'DATABASE_NOT_REPLICATED';
        if(records.some((r) => !r.filled)) return 'MIRROR_EMPTY';
        if(channels.some((c) => c.waiting)) return 'MASTER_NOT_HEARD_YET';
        return null;
    }

    // Whether the server's replication filters leave out the database of a reading.
    leftOut(record, server){
        return Boolean(record.schema) && record.server === server.server && leavesOut(server.replication.channel.row, record.schema);
    }

    // Whole seconds since the oldest data was last complete, or null when unknown.
    ageSeconds(now){
        const channels = [...this.records.values()].filter((r) => r.replication).map((r) => r.replication.channel);
        if(!channels.length || channels.some((c) => !c || c.completeTo === null)) return null;
        return Math.max(0, Math.round((now - Math.min(...channels.map((c) => c.completeTo))) / 1000));
    }

    /**
     * The copy's verdict on itself, from the last readings and no new query.
     *
     * @returns {{healthy: boolean, fields: object}} the verdict and the health answer's fields
     */
    health(){
        const now = this.now();
        const age = this.ageSeconds(now);
        let reason = this.fault(now);
        if(!reason && age === null) reason = 'REPLICATION_NOT_RUNNING';
        if(!reason && age > this.maxAgeS) reason = 'DATA_TOO_OLD';
        const fields = { copy: 'display-only', data_age_seconds: age, max_data_age_seconds: this.maxAgeS };
        if(reason) fields.reason = reason;
        if(reason && reason.startsWith('HEARTBEAT_')) fields.max_heartbeat_period_seconds = this.maxHeartbeatS;
        return { healthy: !reason, fields };
    }

    // Log a change of verdict once, and act for as long as the copy is not healthy.
    noteState(){
        const { healthy, fields } = this.health();
        const state = healthy ? 'healthy' : fields.reason;
        if(state !== this.lastState)
            log[healthy ? 'info' : 'warn']('DISPLAY_COPY_HEALTH_CHANGED', { state, ...fields });
        this.lastState = state;
        if(!healthy && this.whileUnhealthy) this.whileUnhealthy();
    }
}

module.exports = { DataAge, advanceChannel, SAMPLE_INTERVAL_MS };
