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
 *
 * XChain Explorer - connection pools, query execution and the caches
 *
 * Proposal B stage 1: everything between the Database instance and a live
 * MariaDB connection. The per-coin pool set (indexer, decoder, checkpoint and
 * hub-mirror), the topology guards that refuse a misconfigured install, the
 * connect/release pair, the two statement runners (doQuery and its decoder
 * sibling), and the LRU caches whose keys carry the per-coin reorg generation
 * that makes them safe to hold across a rewind.
 *
 * Why these travel together: the caches are keyed by the reorg generation the
 * pool layer bumps, and doQuery is the only place a pool failure turns into a
 * DbQueryError rather than an empty result. Splitting the three would put a
 * cache invalidation in one file and the event that drives it in another.
 * So they still reach db/index.js as ONE object, exported below; only the
 * source is read from several files, because together they run past the size
 * a file should have:
 *
 *   - connection/cache.js      the LRU helpers, the action cacheability rule and
 *                              both per-coin generations (reorg and tip)
 *   - connection/pools.js      closing and lazily rebuilding the pool maps, the
 *                              decoder endpoint and the checkpoint-schema guard
 *   - connection/pool_setup.js the steps setupConnectionPools runs for each
 *                              coin/network (plain functions, not methods)
 *   - this file                setupConnectionPools itself, connect/release and
 *                              the two statement runners
 *
 * setupConnectionPools and the runners stay here because this file is the one
 * that requires mariadb. The unit suites stub the driver on this file by
 * proxyquire, which substitutes only this file's own direct requires, so the
 * driver is handed to pool_setup.js as an argument rather than required there.
 *
 * HOW THIS ATTACHES
 *
 * The methods are authored as class bodies (this file's and each part's) and
 * composeReaderParts folds their prototypes into the one object exported here,
 * so db/index.js can copy them onto Database.prototype verbatim. Nothing
 * here is ever instantiated: `this` is the Database instance at call time,
 * exactly as it was when these methods sat inline, so every helper
 * (this.doQuery, this.util, this.explorer, ...) resolves the same way and no
 * caller changed. An object literal would have needed a comma between every
 * method, which turns a pure move into a diff nobody can read.
 *
 ********************************************************************/

'use strict';

const mariadb = require('mariadb');
const { DbQueryError } = require('./shared.js');
const { composeReaderParts } = require('./reader_parts.js');
const { resetPoolMaps, installPoolMaps, setNetworkPools } = require('./connection/pool_setup.js');
const poolSizing = require('../mirror/pool_sizing.js');
const { READ_DEADLINE } = require('./query_sql/page_reads/reader.js');

// The two method parts this entry composes with its own class body below.
const cacheMethods = require('./connection/cache.js');
const poolMethods  = require('./connection/pools.js');

// Structured logging. Cached at require time on purpose: getLogger() resolves
// lazily on every call, so this reaches the real shipper once api.js has run
// installObservability and falls through to bare console.* before that, which
// is the shape the unit suites see.
const { getLogger } = require('../observability');
const log = getLogger();

const DB_DEADLINE_EXCEEDED = 'DB_DEADLINE_EXCEEDED';

function deadlineError(timeoutMs){
    let error = new Error('Database read exceeded its ' + timeoutMs + 'ms wall-clock deadline');
    error.code = DB_DEADLINE_EXCEEDED;
    return error;
}

// MariaDB's queryTimeout is a server-side max_statement_time. A server frozen
// below the SQL executor cannot enforce it, so bound both pool acquisition and
// statement completion in this process too. Late-acquired connections are
// destroyed instead of leaking back into the pool after their caller has gone.
function settleByDeadline(work, deadlineAt, options = {}){
    let timeoutMs = Math.max(0, deadlineAt - Date.now());
    return new Promise((resolve, reject) => {
        let settled = false;
        let timer = setTimeout(() => {
            if(settled) return;
            settled = true;
            if(options.onTimeout) options.onTimeout();
            reject(deadlineError(timeoutMs));
        }, timeoutMs);
        Promise.resolve(work).then((value) => {
            if(settled){
                if(options.onLateResolve) options.onLateResolve(value);
                return;
            }
            settled = true;
            clearTimeout(timer);
            resolve(value);
        }, (error) => {
            if(settled) return;
            settled = true;
            clearTimeout(timer);
            reject(error);
        });
    });
}

function destroyConnection(connection){
    if(connection && typeof connection.destroy === 'function'){
        try { connection.destroy(); } catch(e) { /* already unusable */ }
    }
}

function queryDeadlineMs(db, config, poolOverride){
    let entry = !poolOverride && db.pools && db.pools[config.coin];
    let configured = entry && entry.config ? Number(entry.config.queryTimeout) : NaN;
    if(Number.isFinite(configured) && configured > 0) return configured;
    return poolSizing.resolveQueryTimeout(poolOverride ? 'decoder' : 'indexer');
}

// Bound MariaDB execution too, using the page's remaining budget.
function statementWithDeadline(config, query, timeoutMs, deadlineAt){
    if(config[READ_DEADLINE] === undefined) return query;
    return {
        ...(typeof query === 'object' ? query : { sql: query }),
        timeout: Math.max(1, Math.min(timeoutMs, deadlineAt - Date.now()))
    };
}

// One pool setup pass; setupConnectionPools runs these one at a time.
async function setupConnectionPoolsOnce(db, setup){
    let coinConfigs = await db.configInfo.getConfig()
    let oldPools = [db.pools, db.decoderPools];
    let next = Object.create(db);
    resetPoolMaps(next);
    let networks = ['mainnet', 'testnet', 'regtest'];
    try {
        for(let coin in coinConfigs){
            let info = coinConfigs[coin];
            if(info.mainnet || info.testnet || info.regtest){
                for(let net in info){
                    // Only a known network whose config names an indexer database
                    // can back a pool set.
                    if(networks.includes(net) && !db.util.isNull(info[net].database) && !db.util.isNull(info[net].database.indexer)){
                        setup.coin = (net === 'testnet' ? 'T' : net === 'regtest' ? 'R' : '') + coin;
                        setNetworkPools(next, mariadb, info, coin, net);
                    }
                }
            }
        }

        setup.coin = Object.keys(next.pools).join(',') || setup.coin;
        next.assertCheckpointDbForServingCoins();
    } catch(e){
        await db.endPools([next.pools, next.decoderPools]);
        throw e;
    }

    installPoolMaps(db, next);
    await db.endPools(oldPools);
}

class DatabaseConnection {
    // Serialized: the init path (cache.js) and the config-changed handler
    // (index.js) can both enter while the hub config is still arriving. Each
    // call queues behind the previous one so publication and draining stay in
    // generation order and no pool set is orphaned.
    setupConnectionPools(){
        let setup = { coin: 'unknown' };
        let run = (this._poolSetupTail || Promise.resolve()).then(() => setupConnectionPoolsOnce(this, setup));
        this._poolSetupTail = run.catch((error) => {
            log.error('POOL_SETUP_FAILED', {
                coin: setup.coin,
                reason: error && error.message ? error.message : String(error)
            });
        });
        return run;
    }

    /******************************************************************
     * Common database connection functions (connect / release)
     *****************************************************************/

    async getConnection(config){
        if(this.transactionConnection)
            return this.transactionConnection;
        let connection = null,
            retryCount = 0,
            maxRetrys  = 3;
        let pool = (this.pools[config.coin]) ? this.pools[config.coin].pool : null;
        // Lazy recovery: a missing pool usually means the explorer started before
        // the hub was reachable and never built pools for this coin. Rebuild from
        // current config once (throttled) and retry, rather than failing every
        // read until a manual restart.
        if(!pool){
            await this.rebuildPoolsIfStale();
            pool = (this.pools[config.coin]) ? this.pools[config.coin].pool : null;
        }
        if(pool){
            while(connection == null){
                try {
                    connection = await pool.getConnection();
                } catch (e){
                    if(this.configInfo.env.DEBUG) log.debug('DB_CONNECTION_ERROR', { coin: config && config.coin, err: e && e.message ? e.message : e });
                    connection = null;
                    if(retryCount <= maxRetrys){
                        retryCount++;
                        log.info('DB_CONNECT_RETRY', { coin: config && config.coin, attempt: retryCount });
                        await this.util.sleep(1000);
                        pool = (this.pools[config.coin]) ? this.pools[config.coin].pool : pool;
                    } else {
                        log.info('DB_CONNECT_FAILED', { coin: config && config.coin, attempts: maxRetrys, err: e && e.message ? e.message : e });
                        break;
                    }
                }
            }
        } else {
            log.info('DB_POOL_UNAVAILABLE', { coin: config && config.coin });
        }
        this.transactionConnection = connection;
        return connection;
    }

    async releaseConnection(){
        if(this.transactionConnection != null){
            await this.transactionConnection.release();
            this.transactionConnection = null;
        }  
    }

    // Run a decoder-DB read. Same-credentials deployments reuse the indexer
    // pool (the query is database-qualified); xchain-node installs (per-service
    // DB users) run on the dedicated per-coin decoder pool created at init.
    async doDecoderQuery(config, query, args){
        let dedicated = this.decoderPools ? this.decoderPools[config.coin] : null;
        return this.doQuery(config, query, args, dedicated || null);
    }

    // Runs a read and returns the rows. A GENUINE failure (no pool, connection
    // unavailable after retries, or a rejected statement) THROWS a DbQueryError
    // rather than returning a falsy value (M-4). A swallowed-into-false failure
    // is indistinguishable at the call site from a successful empty SELECT, so a
    // transient outage would render as "no data" (an address showing zero
    // balance). The request layer catches DbQueryError and answers 5xx; a
    // successful query still returns its (possibly empty) array, so a genuinely
    // empty result stays 200. A null query is an explicit no-op and returns false
    // (not a failure). Callers that must tolerate an outage (the /status health
    // read, the WS poll loops, decoder-tip reads) wrap their own calls.
    async doQuery(config, query, args, poolOverride = null, options = {}){
        if(this.util.isNull(query)) return false;
        let pool = poolOverride || ((this.pools[config.coin]) ? this.pools[config.coin].pool : null);
        if(!pool){
            log.info('DB_POOL_UNAVAILABLE', { coin: config && config.coin });
            throw new DbQueryError('No database connection pool for ' + (config && config.coin));
        }
        let timeoutMs = options.timeoutMs || queryDeadlineMs(this, config, poolOverride);
        let deadlineAt = Math.min(Date.now() + timeoutMs, config[READ_DEADLINE] ?? Infinity);
        // Stop before acquiring a connection once this page has used its budget.
        if(deadlineAt <= Date.now()) throw new DbQueryError('Database page read deadline exceeded');
        let db = null,
            retryCount = 0,
            maxRetrys  = 3;
        while(db === null){
            try {
                let acquisition = pool.getConnection();
                db = await settleByDeadline(acquisition, deadlineAt, {
                    onLateResolve: destroyConnection
                });
            } catch (e){
                if(this.configInfo.env.DEBUG) log.debug('DB_CONNECTION_ERROR', { coin: config && config.coin, err: e && e.message ? e.message : e });
                db = null;
                if(e && e.code === DB_DEADLINE_EXCEEDED)
                    throw new DbQueryError(e.message, e);
                if(retryCount <= maxRetrys){
                    retryCount++;
                    log.info('DB_CONNECT_RETRY', { coin: config && config.coin, attempt: retryCount });
                    await this.util.sleep(1000);
                    // A pinned pool stays: its caller asks about that very account.
                    if(!options.pinPool) pool = poolOverride ? ((this.decoderPools && this.decoderPools[config.coin]) || pool) :
                        ((this.pools[config.coin]) ? this.pools[config.coin].pool : pool);
                } else {
                    log.info('DB_CONNECT_FAILED', { coin: config && config.coin, attempts: maxRetrys, err: e && e.message ? e.message : e });
                    throw new DbQueryError('Database connection unavailable after ' + maxRetrys + ' retries', e);
                }
            }
        }
        let result = false;
        let discard = false;
        try {
            result = await settleByDeadline(db.query(statementWithDeadline(config, query, timeoutMs, deadlineAt), args), deadlineAt, {
                onTimeout: () => {
                    discard = true;
                    destroyConnection(db);
                }
            });
        } catch (error){
            if(!options.suppressErrorLog){
                if(this.configInfo.env.DEBUG) log.debug('SQL_QUERY_ERROR', { coin: config && config.coin, err: error && error.message, stack: error && error.stack });
                else log.error('SQL_QUERY_FAILED', { coin: config && config.coin, err: error.message, stack: error.stack });
            }
            throw new DbQueryError('SQL query failed: ' + (error && error.message), error);
        } finally {
            if(!discard) db.release();
        }
        return result;
    }
}

module.exports = composeReaderParts(DatabaseConnection.prototype, cacheMethods, poolMethods);
