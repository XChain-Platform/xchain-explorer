/*********************************************************************
 *
 * Copyright © 2025–2027 Dankest, LLC
 * Based on XChain Platform by Dankest, LLC – https://dankest.llc
 *
 * SPDX-License-Identifier: AGPL-3.0-or-later
 *
 * This file is part of XChain Platform. Licensed under the GNU Affero
 * General Public License v3.0 or later; see LICENSE.md. A commercial
 * license (without AGPL source-disclosure terms) is available -
 * contact legal@dankest.llc.
 *
 *
 **********************************************************************
 *
 * XChain Explorer - how much preview work runs at once, and how often
 *
 ********************************************************************/

'use strict';

const { LIMITS, memory, digest } = require('./memory.js');

// Runs so many jobs at once, lets so many more wait for so long, refuses the rest.
class Gate {
    constructor({ atOnce, queue, waitMs }){
        Object.assign(this, { atOnce, queue, waitMs, running: 0, waiting: [] });
    }

    enter(){
        if(this.running < this.atOnce){
            this.running++;
            return Promise.resolve(true);
        }
        if(this.waiting.length >= this.queue) return Promise.resolve(false);
        return new Promise((resolve) => {
            const place = { resolve };
            place.timer = setTimeout(() => {
                this.waiting.splice(this.waiting.indexOf(place), 1);
                resolve(false);
            }, this.waitMs);
            this.waiting.push(place);
        });
    }

    leave(){
        const next = this.waiting.shift();
        if(!next) return void this.running--;
        clearTimeout(next.timer);
        next.resolve(true);
    }

    /** Run the job, or throw SHARE_BUSY without starting it. */
    async run(job){
        if(!await this.enter()) throw Object.assign(new Error('share: busy'), { code: 'SHARE_BUSY' });
        try { return await job(); } finally { this.leave(); }
    }
}

const WINDOW_MS = 60 * 1000;

// Counts events by key in windows of a minute. The number of keys is bounded.
class MinuteCount {
    constructor(limit, keys = 10000){
        this.limit = limit;
        this.counts = memory(LIMITS.clients, { max: keys, ttl: WINDOW_MS, noUpdateTTL: true });
    }

    allow(asked){
        const key = digest(asked);
        const count = (this.counts.get(key) || 0) + 1;
        if(count > this.limit) return false;
        this.counts.set(key, count);
        return true;
    }
}

module.exports = { Gate, MinuteCount };
