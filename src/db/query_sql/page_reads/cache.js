// Copyright © 2025-2026 Dankest, LLC
// SPDX-License-Identifier: AGPL-3.0-or-later

'use strict';

const { READ_DEADLINE, pageReader, readTip } = require('./reader.js');
const { DbQueryError } = require('../../shared.js');
const { serialize } = require('node:v8');

const TTL_MS = 10000;
const MAX_ENTRIES = 500;
const MAX_BYTES = 20 * 1000 * 1000;
const METHODS = new Set(['getDispensers', 'getDispensersAccepted']);

function cacheKey(db, config, generation){
    const data = config.data;
    const query = Object.entries(data.query || {}).sort(([a], [b]) => a.localeCompare(b));
    return JSON.stringify([config.coin, db._reorgGen?.[config.coin] || 0, generation,
        config.type, data.method, data.type, data.search, data.search2, query, data.offset]);
}

// Return private copies because response assembly sorts and augments rows.
function answer(config, value){
    // Refuse work that finished after the page's freshness budget.
    if(Date.now() - value.at >= TTL_MS) throw new DbQueryError('Database page read deadline exceeded');
    if(value.sql !== undefined) config.data.sql = structuredClone(value.sql);
    config.data.offset = structuredClone(value.offset);
    config.readFreshness = structuredClone(value.freshness);
    if(config.readFreshness && Number(value.tipTime) > 0)
        config.readFreshness.tip_age_seconds = Math.max(0, Math.floor(Date.now() / 1000) - Number(value.tipTime));
    return structuredClone(value.result);
}

// Share the tip probe as well as the page work during a request burst.
async function generationFor(db, config){
    if(!db._pageReadGenerations) db._pageReadGenerations = new Map();
    const flights = db._pageReadGenerations;
    let flight = flights.get(config.coin);
    if(!flight){
        flight = Promise.resolve().then(() => db.resultCacheGeneration(config));
        flights.set(config.coin, flight);
    }
    try { return await flight; }
    finally { if(flights.get(config.coin) === flight) flights.delete(config.coin); }
}

async function loadPage(db, config, read, at){
    const reader = pageReader(db);
    config[READ_DEADLINE] = at + TTL_MS;
    const tip = await readTip(reader, config);
    const result = await read(reader);
    return { at, result, sql: config.data.sql, offset: config.data.offset,
        freshness: config.readFreshness, tipTime: tip.time };
}

// Evict completed answers in insertion order within the total byte budget.
function trimAnswers(cache){
    let bytes = 0;
    for(const entry of cache.values()) bytes += entry.bytes || 0;
    for(const [key, entry] of cache){
        if(bytes <= MAX_BYTES) break;
        if(!entry.pending){
            bytes -= entry.bytes;
            cache.delete(key);
        }
    }
}

// Collapse equal reads and cap their age from the start of database work.
async function cachedPageRead(db, config, read){
    if(!METHODS.has(config.data.method)) return read(db);
    const at = Date.now();
    config[READ_DEADLINE] = at + TTL_MS;
    const generation = await generationFor(db, config);
    if(!db._pageReads) db._pageReads = new Map();
    const cache = db._pageReads;
    const key = cacheKey(db, config, generation);
    const hit = cache.get(key);
    // Retry failed shared reads one at a time under the original statement limit.
    if(hit && (hit.pending || Date.now() - hit.at < TTL_MS)) return hit.work.then((value) => answer(config, value)).catch(() => {
        delete config[READ_DEADLINE];
        return hit.retry = (hit.retry || Promise.resolve()).catch(() => {}).then(() => read(db));
    });
    cache.delete(key);
    // Expire old keys before evicting a still-useful answer.
    for(const [name, entry] of cache)
        if(!entry.pending && Date.now() - entry.at >= TTL_MS) cache.delete(name);
    if(cache.size >= MAX_ENTRIES){
        const oldest = [...cache].find(([, entry]) => !entry.pending);
        // Retain active equal reads even when every slot is busy.
        if(!oldest) throw new DbQueryError('Database page read capacity exceeded');
        cache.delete(oldest[0]);
    }
    const entry = { at, pending: true, work: Promise.resolve().then(() => loadPage(db, config, read, at)) };
    cache.set(key, entry);
    try {
        const value = await entry.work;
        entry.pending = false;
        entry.bytes = Buffer.byteLength(key) + serialize(value).byteLength;
        if(generation === null && cache.get(key) === entry) cache.delete(key);
        trimAnswers(cache);
        return answer(config, value);
    } catch(error){
        if(cache.get(key) === entry) cache.delete(key);
        throw error;
    }
}

module.exports = { cachedPageRead, TTL_MS, MAX_ENTRIES };
