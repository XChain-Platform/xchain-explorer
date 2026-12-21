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
 * XChain Explorer - hub checkpoint and price source freshness
 *
 ********************************************************************/

'use strict';

const { getLogger } = require('../../../observability');
const log = getLogger();

// Allow 3 h per checkpoint (all chains follow the 6-BTC-block cadence).
// Allow two 10-minute oracle rounds before prices read stale.
const HUB_SOURCE_MAX_AGE_DEFAULT_S = 10800;
const HUB_PRICE_MAX_AGE_DEFAULT_S = 1200;

function envThreshold(db, name, coin, fallback){
    const env = db.configInfo && db.configInfo.env || {};
    const perCoin = Number(env[name + '_' + String(coin).toUpperCase()]);
    if(Number.isFinite(perCoin) && perCoin >= 0) return perCoin;
    const global = Number(env[name]);
    if(Number.isFinite(global) && global >= 0) return global;
    return fallback;
}

function checkpointKey(chain, network){
    return String(chain) + '\u0000' + String(network);
}

function configuredGroups(db, coins){
    const pools = new Map();
    for(const coin of coins){
        const src = db.checkpointDb && db.checkpointDb[coin];
        if(!src || !/^[A-Za-z0-9_$]+$/.test(src.name)) continue;
        const pool = db.pools && db.pools[coin] ? db.pools[coin].pool : undefined;
        if(!pools.has(pool)) pools.set(pool, new Map());
        const schemas = pools.get(pool);
        if(!schemas.has(src.name)) schemas.set(src.name, []);
        schemas.get(src.name).push({ coin, src });
    }
    const groups = [];
    for(const [pool, schemas] of pools)
        for(const [schema, entries] of schemas) groups.push({ pool, schema, entries });
    return groups;
}

function settleBy(work, deadlineAt){
    const remainingMs = Math.max(0, deadlineAt - Date.now());
    let timer;
    const settled = Promise.resolve(work).then(
        rows => ({ rows }), error => ({ error }));
    const late = new Promise(resolve => {
        timer = setTimeout(() => resolve({ error: new Error('status deadline exceeded') }), remainingMs);
    });
    return Promise.race([settled, late]).then(result => {
        clearTimeout(timer);
        return result;
    });
}

async function readSchema(db, schema, entries, deadlineAt){
    const config = { coin: entries[0].coin, data: {} };
    const filters = entries.map(() => '(chain=? AND network=?)').join(' OR ');
    const args = entries.flatMap(({ src }) => [src.chain, src.network]);
    const quiet = { suppressErrorLog: true };
    const checkpoints = settleBy(db.doQuery(config,
        'SELECT chain, network, MAX(block_index) AS newest_block, ' +
        'UNIX_TIMESTAMP(MAX(created_at)) AS newest_checkpoint_time FROM `' + schema +
        '`.state_checkpoints WHERE ' + filters + ' GROUP BY chain, network', args, null, quiet), deadlineAt);
    const prices = settleBy(db.doQuery(config,
        "SELECT UNIX_TIMESTAMP(MAX(created_at)) AS newest_price_time FROM `" + schema +
        "`.price_snapshots WHERE status='finalized'", [], null, quiet), deadlineAt);
    const [checkpointRows, priceRows] = await Promise.all([checkpoints, prices]);
    return { checkpointRows, priceRows };
}

function groupReadState(db, pool, schema){
    const pools = db._hubSourceReadStates || (db._hubSourceReadStates = new Map());
    if(!pools.has(pool)) pools.set(pool, new Map());
    const schemas = pools.get(pool);
    if(!schemas.has(schema)) schemas.set(schema, {});
    return schemas.get(schema);
}

function recordReadState(db, group, source, result){
    const state = result.error ? 'unavailable' : 'ok';
    const previous = groupReadState(db, group.pool, group.schema);
    if(previous[source] !== state && (state === 'unavailable' || previous[source] === 'unavailable')){
        log.warn('HUB_SOURCE_READ_STATE_CHANGED', {
            source, schema: group.schema, coins: group.entries.map(entry => entry.coin),
            from: previous[source] || null, to: state,
            err: result.error && result.error.message ? result.error.message : undefined
        });
    }
    previous[source] = state;
}

class HubSourceHealthReaders {
    // One checkpoint query and one price query per distinct pool and schema.
    // Every coin sharing both is classified from those same two results.
    async getHubSourceHealth(coins, nowSec, deadlineMs){
        const hubSource = {}, hubPrice = {};
        const now = Number.isFinite(Number(nowSec)) ? Number(nowSec) : Math.floor(Date.now() / 1000);
        const groups = configuredGroups(this, coins);
        const timeoutMs = Number.isFinite(Number(deadlineMs)) && Number(deadlineMs) >= 0
            ? Number(deadlineMs) : 8000;
        const deadlineAt = Date.now() + timeoutMs;
        const readings = await Promise.all(groups.map(async group => ({
            group,
            reading: await readSchema(this, group.schema, group.entries, deadlineAt)
        })));
        for(const { group, reading } of readings){
            const { entries } = group;
            const { checkpointRows, priceRows } = reading;
            recordReadState(this, group, 'checkpoints', checkpointRows);
            recordReadState(this, group, 'prices', priceRows);
            const rows = checkpointRows.rows || [];
            const byChain = new Map(rows.map(row =>
                [checkpointKey(row.chain, row.network), Number(row.newest_checkpoint_time)]));
            const priceRow = priceRows.rows && priceRows.rows[0];
            const priceTime = priceRow && priceRow.newest_price_time != null
                ? Number(priceRow.newest_price_time) : NaN;
            for(const { coin, src } of entries){
                const checkpointTime = byChain.get(checkpointKey(src.chain, src.network));
                const maxAge = envThreshold(this, 'EXPLORER_HUB_SOURCE_MAX_AGE_S', coin,
                    HUB_SOURCE_MAX_AGE_DEFAULT_S);
                if(checkpointRows.error) hubSource[coin] = 'unavailable';
                else if(!byChain.has(checkpointKey(src.chain, src.network))) hubSource[coin] = 'empty';
                else hubSource[coin] = Number.isFinite(checkpointTime) &&
                    now - checkpointTime <= maxAge ? 'ok' : 'stale';
                if(src.network !== 'mainnet'){
                    hubPrice[coin] = 'none';
                    continue;
                }
                const priceMaxAge = envThreshold(this, 'EXPLORER_HUB_PRICE_MAX_AGE_S', coin,
                    HUB_PRICE_MAX_AGE_DEFAULT_S);
                if(priceRows.error) hubPrice[coin] = 'unavailable';
                else if(!Number.isFinite(priceTime)) hubPrice[coin] = 'none';
                else hubPrice[coin] = now - priceTime <= priceMaxAge ? 'ok' : 'stale';
            }
        }
        const degraded = Object.values(hubSource).some(status => status !== 'ok') ||
            Object.values(hubPrice).some(status => status !== 'ok' && status !== 'none');
        return { hub_source: hubSource, hub_price: hubPrice, health: degraded ? 'degraded' : 'ok' };
    }
}

module.exports = HubSourceHealthReaders.prototype;
