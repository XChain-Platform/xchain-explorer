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
 * XChain Explorer - request-scoped database and cache timing
 *
 * The request middleware owns one AsyncLocalStorage record. Pool and cache
 * helpers update that record without passing request state through every reader,
 * and the writeHead hook exposes the final values before Node flushes headers.
 * Shared single-flight and background loads count against the request that
 * started them, because that request owns the async context they inherit.
 *
 ********************************************************************/

'use strict';

const { AsyncLocalStorage } = require('async_hooks');

const REQUEST_TIMING_STORAGE = Symbol.for('xchain.requestTimingStorage');
const ACTIVE_STATEMENT_STORAGE = Symbol.for('xchain.activeStatementStorage');
const POOL_INSTRUMENTED = Symbol.for('xchain.requestTimingPoolInstrumented');
const CONNECTION_INSTRUMENTED = Symbol.for('xchain.requestTimingConnectionInstrumented');

function sharedStorage(symbol){
    if(!globalThis[symbol])
        Object.defineProperty(globalThis, symbol, { value: new AsyncLocalStorage() });
    return globalThis[symbol];
}

let requestTiming = null;
let activeStatement = null;

// Create native async contexts only after diagnostics are enabled or a test
// explicitly starts one, so the default production path has no context cost.
function timingStorage(){
    if(!requestTiming) requestTiming = sharedStorage(REQUEST_TIMING_STORAGE);
    return requestTiming;
}

function statementStorage(){
    if(!activeStatement) activeStatement = sharedStorage(ACTIVE_STATEMENT_STORAGE);
    return activeStatement;
}

function newTimingState(){
    return { queryCount: 0, dbDurationMs: 0, cacheHits: 0, cacheMisses: 0 };
}

function runWithRequestTiming(work){
    return timingStorage().run(newTimingState(), work);
}

function getRequestTiming(){
    const storage = requestTiming || globalThis[REQUEST_TIMING_STORAGE];
    return storage ? storage.getStore() || null : null;
}

function recordCacheLookup(hit){
    const timing = getRequestTiming();
    if(!timing) return;
    if(hit) timing.cacheHits++;
    else timing.cacheMisses++;
}

function recordStatement(timing, startedAt){
    timing.dbDurationMs += Number(process.hrtime.bigint() - startedAt) / 1e6;
}

async function runStatement(target, original, args, timing, startedAt){
    try {
        return await original.apply(target, args);
    } finally {
        recordStatement(timing, startedAt);
    }
}

function instrumentMethod(target, name){
    const original = target && target[name];
    if(typeof original !== 'function') return;
    target[name] = async function(){
        const timing = getRequestTiming();
        const statement = activeStatement || globalThis[ACTIVE_STATEMENT_STORAGE];
        if(!timing || (statement && statement.getStore())) return original.apply(this, arguments);
        const startedAt = process.hrtime.bigint();
        timing.queryCount++;
        return statementStorage().run(true, runStatement,
            this, original, arguments, timing, startedAt);
    };
}

function markInstrumented(target, marker){
    Object.defineProperty(target, marker, { value: true });
}

function instrumentConnection(connection){
    if(!connection || connection[CONNECTION_INSTRUMENTED]) return connection;
    instrumentMethod(connection, 'query');
    instrumentMethod(connection, 'execute');
    markInstrumented(connection, CONNECTION_INSTRUMENTED);
    return connection;
}

function instrumentPool(pool){
    if(!pool || pool[POOL_INSTRUMENTED]) return pool;
    instrumentMethod(pool, 'query');
    instrumentMethod(pool, 'execute');
    const getConnection = pool.getConnection;
    if(typeof getConnection === 'function'){
        pool.getConnection = async function(){
            const connection = await getConnection.apply(this, arguments);
            return instrumentConnection(connection);
        };
    }
    markInstrumented(pool, POOL_INSTRUMENTED);
    return pool;
}

function duration(value){
    return Math.max(0, value).toFixed(2);
}

function timingHeader(timing, appDurationMs){
    const parts = [
        'db;dur=' + duration(timing.dbDurationMs) + ';desc="' + timing.queryCount + ' queries"',
        'app;dur=' + duration(appDurationMs)
    ];
    if(timing.cacheHits || timing.cacheMisses)
        parts.push('cache;desc="' + (timing.cacheHits ? 'hit' : 'miss') + '"');
    return parts.join(', ');
}

function serverTimingEnabled(env){
    return Boolean(env && (env.DEBUG || env.EXPLORER_SERVER_TIMING === '1'));
}

function applyServerTiming(app, env){
    if(!serverTimingEnabled(env)) return false;
    app.use((req, res, next) => {
        const startedAt = process.hrtime.bigint();
        runWithRequestTiming(() => {
            const timing = getRequestTiming();
            const writeHead = res.writeHead;
            let stamped = false;
            res.writeHead = function(){
                if(!stamped){
                    stamped = true;
                    const appDurationMs = Number(process.hrtime.bigint() - startedAt) / 1e6;
                    this.setHeader('Server-Timing', timingHeader(timing, appDurationMs));
                    this.setHeader('X-Query-Count', String(timing.queryCount));
                }
                return writeHead.apply(this, arguments);
            };
            next();
        });
    });
    return true;
}

module.exports = {
    applyServerTiming,
    getRequestTiming,
    instrumentConnection,
    instrumentPool,
    recordCacheLookup,
    runWithRequestTiming,
    serverTimingEnabled,
    timingHeader
};
