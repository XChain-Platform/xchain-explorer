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
 ********************************************************************/

'use strict';

const IndexerConnector = require('../../../connectors/indexer.js');

// Share one indexer health read across public status polls so they cannot drain
// the egress budget used by other routes for the same URL.
const INDEXER_HEALTH_CACHE_MS = 5000;

function indexerHealthCacheMs(db){
    const value = Number(db.indexerHealthCacheMs);
    return db.indexerHealthCacheMs != null && Number.isFinite(value) && value >= 0
        ? value : INDEXER_HEALTH_CACHE_MS;
}

function readIndexerHealth(db, url){
    const cache = db._indexerHealthCache || (db._indexerHealthCache = new Map());
    const now = Date.now();
    const hit = cache.get(url);
    if(hit && (hit.pending || now - hit.t < indexerHealthCacheMs(db))) return hit.outcome;

    const entry = { t: now, pending: true };
    entry.outcome = new IndexerConnector(url).health().then(
        (h) => ({ h }),
        (err) => ({ err })
    ).then((reading) => {
        entry.pending = false;
        entry.t = Date.now();
        return reading;
    });
    cache.set(url, entry);
    return entry.outcome;
}

async function readIndexerBarrierDeadline(db, url){
    if(!url) return null;
    const reading = await readIndexerHealth(db, url);
    const health = reading.h;
    const clearsAt = health && Number(health.stallClearsAt);
    if(!health || health.stallClass !== 'future_block_wait' ||
        !Number.isFinite(clearsAt) || clearsAt <= 0) return null;
    return new Date(clearsAt).toISOString();
}

// Derive the public indexer state from one already-read indexer/decoder position.
// Both /api/status and the pending transaction surfaces use this function so the
// future-block and barrier-hold verdicts cannot drift.
async function deriveIndexerStatus(db, config, lastBlock, decoderTip, coinConfigs, knownNextTime, knownNowSec){
    const out = {
        state: null, wait_clears_at: null,
        next_block_time: null, next_block_future_seconds: null
    };
    const lag = decoderTip === null ? null : Math.max(0, Number(decoderTip) - Number(lastBlock));
    if(lag === 0){ out.state = 'live'; return out; }
    if(lag === null || !Number.isFinite(Number(lastBlock))) return out;
    const nextTime = knownNextTime === undefined
        ? await db.getDecoderBlockTime(config, Number(lastBlock) + 1) : knownNextTime;
    if(nextTime === null) return out;
    const nowSec = knownNowSec === undefined ? Math.floor(Date.now() / 1000) : knownNowSec;
    out.next_block_time = nextTime;
    out.next_block_future_seconds = Math.max(0, Number(nextTime) - nowSec);
    if(Number(nextTime) > nowSec){
        out.state = 'future_block_wait';
        out.wait_clears_at = new Date(Number(nextTime) * 1000).toISOString();
        return out;
    }
    out.state = 'behind';
    const networks = coinConfigs && coinConfigs.COIN_NETWORKS || {};
    const prefixes = coinConfigs && coinConfigs.COIN_PREFIXES || { mainnet: '', testnet: 'T', regtest: 'R' };
    const code = String(config.coin || '').toUpperCase();
    let parsed = null;
    for(const network in prefixes){
        const prefix = prefixes[network];
        if(prefix && code.startsWith(prefix) && networks[code.slice(prefix.length)]){
            parsed = { coin: code.slice(prefix.length), network };
            break;
        }
    }
    if(!parsed && networks[code]) parsed = { coin: code, network: 'mainnet' };
    const url = IndexerConnector.resolveIndexerUrl(parsed && parsed.coin, parsed && parsed.network);
    out.wait_clears_at = await readIndexerBarrierDeadline(db, url);
    return out;
}

module.exports = { readIndexerHealth, readIndexerBarrierDeadline, deriveIndexerStatus, INDEXER_HEALTH_CACHE_MS };
