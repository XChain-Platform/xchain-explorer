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
 * XChain Explorer - what a display-only copy reads to judge itself
 *
 * One status query per database server and one small read per database the pages
 * use, each through the account that serves it: an account that lost its rights,
 * or a missing schema, is not visible in the replication status.
 *
 * The readings hold connections of their own. Through the serving pools a few slow
 * page queries would look like a lost database, on every copy at the same time.
 *
 ********************************************************************/

'use strict';

const { STATUS_SQL, oneRow, hubRowsSql } = require('../db/display_sql.js');

// Enough that a few stuck databases leave a connection for the others.
const OWN_CONNECTIONS = 4;

const serverOf = (account) => account.host + ':' + account.port;

// The account of the decoder database of one pool key, from the loaded config.
function decoderAccount(config, db, key){
    const base    = db.baseCoin && db.baseCoin[key];
    const network = key === base ? 'mainnet' : (key[0] === 'T' ? 'testnet' : 'regtest');
    const entry   = config && config[base] && config[base][network];
    const decoder = entry && entry.database && entry.database.decoder;
    if(!decoder) return {};
    return { host: decoder.db_host || decoder.host, port: decoder.db_port || decoder.port,
        user: decoder.user, password: decoder.pass };
}

/**
 * Every reading one pass takes, by name: no server and no table twice.
 *
 * @param {object} db the explorer's database instance
 * @returns {Promise<Map<string, object>>} name -> { server, coin, account, pool, sql, schema }
 */
async function listReadings(db){
    const readings = new Map();
    const add = (use, coin, account, pool, schema, sql) => {
        const server = serverOf(account);
        if(!readings.has('replication ' + server))
            readings.set('replication ' + server, { server, coin, account, pool, sql: STATUS_SQL });
        const name = [use, server, account.user, schema].join(' ');
        if(!readings.has(name)) readings.set(name, { server, coin, account, pool, sql, schema });
    };
    const dedicated = db.decoderPools || {}, decoderDb = db.decoderDb || {}, checkpointDb = db.checkpointDb || {};
    const config = Object.keys(dedicated).length ? await db.configInfo.getConfig() : null;
    for(const coin of Object.keys(db.pools || {})){
        const account = db.pools[coin].config || {};
        const own = dedicated[coin];
        const hub = checkpointDb[coin] || {};
        add('indexer', coin, account, null, account.database, oneRow(account.database, 'blocks'));
        if(own || decoderDb[coin])
            add('decoder', coin, own ? decoderAccount(config, db, coin) : account, own || null,
                decoderDb[coin], oneRow(decoderDb[coin], 'blocks'));
        // A mirror another explorer fills is judged by its rows as well: empty, its routes refuse.
        if(hub.name) add(hub.selfSync ? 'mirror' : 'hub', coin, account, null, hub.name, hubRowsSql(hub.name));
        if(hub.validatorsName)
            add('validators', coin, account, null, hub.validatorsName, oneRow(hub.validatorsName, 'validators'));
        if(hub.telemetryName)
            add('telemetry', coin, account, null, hub.telemetryName, oneRow(hub.telemetryName, 'telemetry_pings'));
    }
    return readings;
}

/**
 * The readings' own small pools, one per database account.
 */
class ReadingPools {

    constructor(createPool, timeoutMs){
        this.createPool = createPool;
        this.timeoutMs  = timeoutMs;
        this.pools      = new Map();
    }

    // The pool of one account, opened on first use.
    forAccount(account){
        const key = JSON.stringify([account.host, account.port, account.user, account.password]);
        if(!this.pools.has(key))
            this.pools.set(key, this.createPool({
                host: account.host, port: account.port, user: account.user, password: account.password,
                connectionLimit: OWN_CONNECTIONS, minimumIdle: 1,
                // Past the reading's own limit, so that limit decides and a late connection is dropped.
                acquireTimeout: this.timeoutMs + 1000, queryTimeout: this.timeoutMs,
                initSql: 'SET SESSION tx_read_only=1'
            }));
        return this.pools.get(key);
    }

    async close(){
        const pools = [...this.pools.values()];
        this.pools.clear();
        await Promise.all(pools.map((pool) => pool.end().catch(() => {})));
    }
}

module.exports = { listReadings, ReadingPools };
