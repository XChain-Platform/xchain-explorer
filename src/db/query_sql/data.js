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
 * XChain Explorer - the two entry points every reader goes through
 *
 * One part of src/db/query_sql.js (the entry composes it through
 * composeReaderParts). getData answers a shaped, cacheable page; getQuery
 * answers the raw [query, args, count] triple the readers build. getData is
 * four steps in order, each in a sibling file: the result-cache lookup
 * (data_cache.js), the row and count queries with their bind arguments
 * (data_rows.js), the per-page post-passes (data_post.js), and the cache store.
 * getQuery clamps the transport's paging (query_limits.js, keyset.js), resolves the
 * data-WHERE, and then calls the reader method itself.
 *
 * A method that runs its own reads and returns [object] (getXcall, getPoll, the
 * M4 compositions) short-circuits the arg-assembly path here: getData takes its
 * `typeof query === 'object'` branch instead.
 *
 * Authored as a class body whose prototype is exported, like every other family
 * under src/db/: `this` is the Database instance at call time.
 *
 ********************************************************************/

'use strict';

const { resultCacheLookup, resultCacheStore } = require('./data_cache.js');
const { cachedPageRead } = require('./page_reads/cache.js');
const { runListQuery } = require('./data_rows.js');
const { applyPostPasses } = require('./data_post.js');
const { setTablesAbsent, isMissingTableError } = require('../schema_probe.js');
const { apiLimit, querySortOrder, apiPageOffset, explorerLimits, explorerOffsets } = require('./query_limits.js');
const { apiKeyset, keysetWalkOrder } = require('./keyset.js');

const CANONICAL_TICKERS = Symbol('canonicalTickers');
const TICK_FILTER_TYPES = new Set(['token', 'tick', 'gate']);
const TICK_FILTER_METHODS = new Set([
    'getMarket', 'getMarkets', 'getMarketOrders', 'getOrderbook',
    'getMarketHistory', 'getProject', 'getProjectTokens'
]);

async function canonicalTicker(db, config, value){
    if(db.util.isNull(value)) return value;
    let canonical = await db.getCanonicalTick(config, value);
    return db.util.isNull(canonical) ? value : canonical;
}

async function canonicalizeTickerFilters(db, config){
    if(config[CANONICAL_TICKERS]) return;
    let data = config.data || {};
    if(TICK_FILTER_TYPES.has(data.type) || TICK_FILTER_METHODS.has(data.method))
        data.search = await canonicalTicker(db, config, data.search);
    if(['getMarket', 'getMarketOrders', 'getOrderbook', 'getMarketHistory'].includes(data.method))
        data.search2 = await canonicalTicker(db, config, data.search2);
    if(data.method === 'getActions' && data.query && !db.util.isNull(data.query.tick))
        data.query.tick = await canonicalTicker(db, config, data.query.tick);
    config[CANONICAL_TICKERS] = true;
}

async function runListQueryWithSchemaFallback(db, config, query, args, count, page){
    try {
        return await runListQuery(db, config, query, args, count, page);
    } catch(e){
        const sql = config.data && config.data.sql;
        const optionalTables = sql && sql.optionalTables;
        if(!Array.isArray(optionalTables) || !optionalTables.length || !isMissingTableError(e)) throw e;
        setTablesAbsent(db, config, optionalTables);
        [query, args, count, page] = await db.getQuery(config);
        return runListQuery(db, config, query, args, count, page);
    }
}

class QueryData {

    /******************************************************************
     * General database functions
     *****************************************************************/

    async getData(config){
        return cachedPageRead(this, config, (reader) => readData(reader, config));
    }

    async getQuery(config){
        await canonicalizeTickerFilters(this, config);
        let count = '';
        let query = '';
        let args  = null;
        let page  = null;
        let data  = config.data;
        let q     = (data.query) ? data.query : false;
        let max   = this.getMaxMethodResults(data.method);
        let limit = max;
        if(config.type=='api')
            limit = apiLimit(this, q, max);
        else if(q && q.limit && this.util.isInteger(Number(q.limit)))
            limit = Math.max(1, Math.min(Number(q.limit), max));
        let default_order = (['getBalances'].includes(data.method)) ? 'ASC' : 'DESC';
        let order         = querySortOrder(this, q, default_order);
        if(config.type=='api'){
            apiPageOffset(this, config, q, limit);
            apiKeyset(this, config, q, order);
            order = keysetWalkOrder(config.data.sql, order);
        }
        if(config.type=='explorer'){
            ({ limit, order } = explorerLimits(this, config, q, max, limit, order));
            await explorerOffsets(this, config, q, limit);
        }
        config.data.sql.where.data = await this.getQueryWhereSql(config);
        config.data.sql.order = order
        config.data.sql.limit = limit;
        if(typeof this[data.method] === 'function')
            [query, args, count, page] = await this[data.method](config);
        // A page plan is the optional fourth element, returned only when built.
        return page ? [query, args, count, page] : [query, args, count];
    }
}

async function readData(db, config){
    let data  = [];
    let total = null;
    await canonicalizeTickerFilters(db, config);
    let { cacheName, cacheKey, hit } = await resultCacheLookup(db, config);
    if(hit)
        return hit;
    let [query, args, count, page] = await db.getQuery(config);
    if(typeof query === 'object'){
        data = query;
        if(db.util.isNumeric(count))
            total = count;
    } else {
        [data, total] = await runListQueryWithSchemaFallback(db, config, query, args, count, page);
    }
    // A keyset page read against its requested order is shown in that order.
    if(config.data.sql && config.data.sql.keysetReversed && Array.isArray(data))
        data = data.slice().reverse();
    data = await applyPostPasses(db, config, data);
    resultCacheStore(db, config, cacheName, cacheKey, data, total);
    return [data, total];
}


module.exports = QueryData.prototype;
