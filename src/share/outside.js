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
 * XChain Explorer - pictures and description files from outside servers
 *
 * The addresses come from strangers. Every fetch goes through the
 * guarded GET the icon worker uses, with a narrower gate on top: https on port 443 only, at every hop.
 * A slow server never holds up an answer for long: the fetch goes on by itself and
 * the next request finds what it brought.
 *
 ********************************************************************/

'use strict';

const crypto = require('crypto');
const { httpFetchStart, rejectPrivateLiteral } = require('../icons/downloader/fetch.js');
const ssrfGuard = require('../http/ssrf_guard.js');
const { Gate } = require('./gate.js');
const { LIMITS, memory } = require('./memory.js');
const { pictureType } = require('./picture_type.js');
const { MAX_PICTURE_BYTES } = require('./budget.js');

const FETCH_MS = 15 * 1000;
const FETCHES_AT_ONCE = 8;
const FETCHES_PER_HOST = 3;
// No more requests than this stand waiting for outside servers at one time.
const MAX_WAITING = 6;
const FAILED_MS = 5 * 60 * 1000;
// Hardly a server takes a longer one.
const MAX_ADDRESS = 16 * 1024;
// The first picture of a moving GIF lies within this much of it.
const GIF_START_BYTES = 1000 * 1000;
const OUTSIDE_NAME = /^[0-9a-f]{64}\.bin$/;

function httpsOnly(address){
    const url = new URL(address);
    if(url.protocol !== 'https:' || url.port || url.username || url.password) throw new Error('share: address refused');
    rejectPrivateLiteral(address);
}

// A moving GIF is cut; any other body is wanted whole.
const enough = (head) => pictureType(head) === 'image/gif' ? GIF_START_BYTES : null;

// arweave.net answers its raw address quickest, but not for every file.
function addressesOf(address){
    const url = new URL(address);
    const file = url.hostname === 'arweave.net' ? /^\/([A-Za-z0-9_-]{43})\/?$/.exec(url.pathname) : null;
    return file ? [`https://arweave.net/raw/${file[1]}`, address] : [address];
}

class Outside {
    // The host's own axios and dns, as the relay takes them: a suite that replaces
    // them there must reach this fetch too.
    constructor({ axios, dns, store = null, log = null }, { now = Date.now, fetchMs = FETCH_MS } = {}){
        if(!dns || typeof dns.lookup !== 'function')
            throw new Error('share: host dns binding is missing; refusing to fall back to the real dns module');
        Object.assign(this, { axios, store, log, now, fetchMs, waiting: 0 });
        this.lookup  = ssrfGuard.makeSafeLookup(dns);
        this.jobs    = new Map();
        this.hosts   = new Map();
        this.gate    = new Gate({ atOnce: FETCHES_AT_ONCE, queue: 40, waitMs: FETCH_MS });
        this.failed  = memory(LIMITS.failed, { max: 5000, ttl: FAILED_MS });
        this.recent  = memory(LIMITS.recent);
    }

    async kept(name){
        const recent = this.recent.get(name);
        if(recent || !this.store) return recent || null;
        const stored = await this.store.find(name);
        if(stored) this.recent.set(name, stored);
        return stored;
    }

    async download(address){
        const until = performance.now() + this.fetchMs;
        let last = null;
        for(const url of addressesOf(address)){
            const left = Math.floor(until - performance.now());
            if(left < 100) break;
            try {
                return await httpFetchStart({
                    cfg: { fetchTimeoutMs: left, fetchDeadlineMs: left, maxBytes: MAX_PICTURE_BYTES },
                    rejectPrivateLiteral: httpsOnly, enough
                }, url, { axios: this.axios, SAFE_LOOKUP: this.lookup });
            } catch(error){ last = error; }
        }
        throw last || new Error('share: outside server too slow');
    }

    // Start the fetch of an address, or answer null when its server has enough of them.
    start(name, address){
        const { hostname } = new URL(address);
        const busy = this.hosts.get(hostname) || 0;
        if(busy >= FETCHES_PER_HOST) return null;
        this.hosts.set(hostname, busy + 1);
        const job = {};
        job.done = this.gate.run(async () => {
            const bytes = await this.download(address);
            this.recent.set(name, { bytes, at: this.now() });
            if(this.store) await this.store.put(name, bytes);
            return bytes;
        }).catch((error) => {
            this.failed.set(name, true);
            if(this.log) this.log.info('SHARE_OUTSIDE_FAILED', { host: hostname, err: error && error.message });
            return null;
        }).finally(() => {
            this.jobs.delete(name);
            const left = this.hosts.get(hostname) - 1;
            if(left) this.hosts.set(hostname, left); else this.hosts.delete(hostname);
        });
        this.jobs.set(name, job);
        return job;
    }

    async waitFor(job, until){
        const left = until - this.now();
        if(left <= 0 || this.waiting >= MAX_WAITING) return undefined;
        let timer;
        this.waiting++;
        try {
            return await Promise.race([job.done, new Promise((resolve) => { timer = setTimeout(resolve, left); })]);
        } finally {
            this.waiting--;
            clearTimeout(timer);
        }
    }

    /**
     * What an outside address holds, as far as it is known within the wait.
     *
     * @param {string} address an https address written by a stranger
     * @param {{until: number, freshMs: number}} options until: when this request stops
     *        waiting, as Date.now() counts; freshMs: older bytes are
     *        still used, and fetched again in the background
     * @returns {Promise<{bytes: Buffer|null, waiting: boolean}>}
     */
    async get(address, { until, freshMs }){
        if(address.length > MAX_ADDRESS) return { bytes: null, waiting: false };
        try { httpsOnly(address); } catch(_){ return { bytes: null, waiting: false }; }
        const name = crypto.createHash('sha256').update(address).digest('hex') + '.bin';
        const kept = await this.kept(name);
        const failed = this.failed.has(name);
        if(kept){
            if(this.now() - kept.at > freshMs && !failed && !this.jobs.has(name)) this.start(name, address);
            return { bytes: kept.bytes, waiting: false };
        }
        if(failed) return { bytes: null, waiting: false };
        const job = this.jobs.get(name) || this.start(name, address);
        const bytes = job ? await this.waitFor(job, until) : undefined;
        return { bytes: bytes || null, waiting: bytes === undefined };
    }
}

module.exports = { Outside, OUTSIDE_NAME, GIF_START_BYTES, addressesOf };
