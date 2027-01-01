// Copyright © 2025-2026 Dankest, LLC
// SPDX-License-Identifier: AGPL-3.0-or-later

'use strict';

const READ_DEADLINE = Symbol('pageReadDeadline');

// Reuse each tip observation within one page without sharing mutable readers.
function pageReader(db){
    const reader = Object.create(db);
    for(const name of ['getMaxBlockTime', 'getMaxBlockIndex']){
        const observations = new Map();
        reader[name] = (config) => {
            if(!observations.has(config.coin))
                observations.set(config.coin, Promise.resolve().then(() => db[name].call(reader, config)));
            return observations.get(config.coin);
        };
    }
    return reader;
}

// Keep the answer's real indexed tip even when a later request hits its cache.
async function readTip(reader, config){
    const [height, time] = await Promise.all([
        reader.getMaxBlockIndex(config), reader.getMaxBlockTime(config)
    ]);
    const freshness = config.readFreshness;
    if(freshness && Number(time) > 0){
        config.readFreshness = { ...freshness, tip_block: height, tip_time: Number(time),
            tip_age_seconds: Math.max(0, Math.floor(Date.now() / 1000) - Number(time)) };
    }
    return { height, time };
}

module.exports = { READ_DEADLINE, pageReader, readTip };
