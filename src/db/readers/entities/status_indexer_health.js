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

module.exports = { readIndexerHealth, readIndexerBarrierDeadline, INDEXER_HEALTH_CACHE_MS };
