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
 *
 * XChain Explorer - the shared stats readiness read model
 *
 * Each response section names the stats families it reads. When any family
 * is not ready, that section is null and the response body carries a top-level
 * `counting` array naming those families. The reader never runs that section's
 * statements while it is counting, so no fallback scan exists.
 *
 * One bounded query reads every requested readiness flag. The result is cached
 * per coin and reorg generation, and concurrent cold reads for a coin share one
 * in-flight promise. A replica that predates stats_counts is treated as having
 * no ready families until the cache expires.
 *
 ********************************************************************/

'use strict';

const { isMissingTableError } = require('./schema_probe.js');

function responseFor(families, flags){
    const ready = {};
    const counting = [];
    for(const family of families){
        ready[family] = flags[family] === true;
        if(!ready[family]) counting.push(family);
    }
    return { ready, counting: counting.sort() };
}

async function readFlags(db, config, families){
    const flags = {};
    for(const family of families) flags[family] = false;
    if(families.length === 0) return { flags, missingTable: false };

    const buckets = families.map(family => family + '.ready');
    const placeholders = buckets.map(() => '?').join(',');
    let rows;
    try {
        rows = await db.doQuery(config,
            `SELECT bucket, value FROM stats_counts WHERE scope='meta' AND bucket IN (${placeholders})`,
            buckets);
    } catch(err){
        if(isMissingTableError(err)) return { flags, missingTable: true };
        throw err;
    }

    const familyByBucket = new Map(buckets.map((bucket, index) => [bucket, families[index]]));
    for(const row of rows || []){
        const family = familyByBucket.get(String(row.bucket));
        if(family !== undefined) flags[family] = Number(row.value) === 1;
    }
    return { flags, missingTable: false };
}

async function statsReadiness(db, config, families){
    const requested = Array.from(new Set((families || []).map(String)));
    const coin = config.coin;
    const generation = db._reorgGen && db._reorgGen[coin] || 0;
    const key = [coin, generation].join('|');
    const ttl = parseInt(db.configInfo.env.EXPLORER_STATS_READY_CACHE_MS, 10) || 15000;

    if(!db._statsReadyCache) db._statsReadyCache = {};
    if(!db._statsReadyLoads) db._statsReadyLoads = {};

    while(true){
        const cached = db._statsReadyCache[coin];
        const cacheValid = cached && cached.key === key &&
            (Date.now() - cached.at) < ttl;
        const flags = cacheValid ? cached.flags : {};
        const missing = requested.filter(family =>
            !Object.prototype.hasOwnProperty.call(flags, family));
        if(missing.length === 0) return responseFor(requested, flags);

        const active = db._statsReadyLoads[coin];
        if(active && active.key === key){
            await active.promise;
            continue;
        }

        const promise = (async function(){
            const loaded = await readFlags(db, config, missing);
            const current = db._statsReadyCache[coin];
            let currentFlags = current && current.key === key &&
                (Date.now() - current.at) < ttl ? current.flags : flags;
            if(loaded.missingTable){
                currentFlags = Object.fromEntries(
                    Object.keys(currentFlags).map(family => [family, false]));
            }
            db._statsReadyCache[coin] = {
                key,
                at: Date.now(),
                flags: Object.assign({}, currentFlags, loaded.flags)
            };
        })();
        db._statsReadyLoads[coin] = { key, promise };
        try {
            await promise;
        } finally {
            if(db._statsReadyLoads[coin] && db._statsReadyLoads[coin].promise === promise)
                delete db._statsReadyLoads[coin];
        }
    }
}

module.exports = { statsReadiness };
