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
 **********************************************************************
 *
 * XChain Explorer - is the picture behind an icon still the same?
 *
 * Every token keeps the addresses its icon came from: the picture, and the info file
 * that named it. Each address is asked again once an hour, however many tokens share
 * it, and only for something newer than what is known. The questions are spread over
 * the hour. With more addresses than the hour has requests for (hour_budget.js), the time
 * between two questions grows, up to about a day, and the one waiting longest goes first.
 *
 * A file on the chain is read again once a day, from our own database, because only a
 * reorg can change it.
 *
 ********************************************************************/

'use strict';

const { sha256 } = require('./names.js');
const { HOUR } = require('./hour_budget.js');

const DAY = 24 * HOUR;
const shortHash = (value) => sha256(value).slice(0, 16);
// A number from 0 to 1 that an address always has, and that lies anywhere for another one.
const placeInHour = (address) => parseInt(sha256(address).slice(0, 8), 16) / 2 ** 32;
const LIMITS = { placeInHour };

// How many requests one question takes, written down only when redirects or second tries make it more than one.
const costOf = (requests) => requests > 1 ? requests : undefined;

class Recheck {
    /** @param {object} parts chain, as the worker has it; budget: the counted fetches; now: the clock */
    constructor({ chain, budget, now }, limits = {}){
        Object.assign(this, { chain, budget, now, limits: { ...LIMITS, ...limits }, spacing: HOUR });
    }

    /**
     * The fetching half of a look at one token: it brings bytes and writes down their addresses.
     *
     * @param {object} place the blockchain of the token
     * @param {number} until the end of this token's time
     * @param {object|null} given what a question just brought, not to be fetched twice
     * @param {boolean} fresh the token is new or says something new
     */
    trail(place, until, given = null, fresh = false){
        const sources = [];
        const purse = { used: 0 };
        const bring = async (source, get) => {
            const entry = this.writeDown(sources, source);
            const before = purse.used;
            const { bytes, url: via, etag, modified } = await get();
            Object.assign(entry, { hash: shortHash(bytes), via, etag, modified, cost: costOf(purse.used - before) });
            return bytes;
        };
        return {
            fetch: (address, hash) => bring({ address, whole: Boolean(hash) },
                () => given && given.bytes && given.address === address && !hash ? given : this.budget.get(address, { until, hash }, { fresh, purse })),
            file: (file) => bring({ address: `${place.coin} action:${file.coin || ''}:${file.index}`, file },
                async () => ({ bytes: await this.chain.file(place.coin, file) })),
            // What gave nothing counts only beside an icon that came from the next address.
            sources: (worked) => sources.filter(({ hash }) => worked || hash)
        };
    }

    writeDown(sources, source){
        const at = this.now();
        const first = at + (source.file ? DAY : this.spacing) * this.limits.placeInHour(source.address);
        const known = sources.find(({ address }) => address === source.address);
        if(!known) sources.push({ ...source, at, next: first });
        return known || sources[sources.length - 1];
    }

    // Every address behind the icons of today, with the tokens that use it. A token that is
    // looked at anew in this round, or names something else by now, is left out.
    addresses(places){
        const now = this.now();
        const all = new Map();
        for(const place of places.values()){
            for(const [tick, { sources, said, next }] of place.tokens){
                if(!sources || next <= now || !place.said.has(tick) || said !== shortHash(place.said.get(tick))) continue;
                for(const source of sources){
                    const known = all.get(source.address) || { last: source, users: [] };
                    if(source.at > known.last.at) known.last = source;
                    known.users.push({ place, tick, source });
                    all.set(source.address, known);
                }
            }
        }
        return [...all.values()];
    }

    /** The addresses to ask in this round, the one waiting longest first. */
    due(places){
        const all = this.addresses(places);
        const web = all.filter(({ last }) => !last.file);
        // A token whose picture cannot be had is tried once a day too.
        const failed = [...places.values()].reduce((sum, { tokens }) => sum + [...tokens.values()].filter(({ fails }) => fails).length, 0);
        this.spacing = this.budget.plan(web.length, web.reduce((sum, { last }) => sum + (last.cost || 1), failed));
        const now = this.now();
        // After a standstill much is due at once, and it too is spread over the rounds of an hour.
        return all.filter(({ last }) => last.next <= now).sort((a, b) => a.last.next - b.last.next).slice(0, this.budget.share);
    }

    question({ last, users: [{ place }] }, until, purse){
        if(last.file) return this.chain.file(place.coin, last.file).then(bytes => ({ bytes }));
        return this.budget.get(last.address, { until, whole: last.whole, known: last }, { purse });
    }

    /**
     * Ask one address.
     *
     * @returns {Promise<{changed: Array<{place, tick}>, address: string, bytes: Buffer|null, error?: string}|null>}
     *          changed: the tokens whose icon came from something else; null when the hour has no
     *          room, and then the address stays due
     */
    async ask({ last, users }, until){
        const spacing = last.file ? DAY : this.spacing;
        const now = this.now();
        const purse = { used: 0 };
        const { address } = last;
        let answer = null;
        let error = null;
        try { answer = await this.question({ last, users }, until, purse); } catch(found){ error = found; }
        if(error && error.notNow) return null;
        // In step with the last time, so the questions stay spread.
        const next = Math.max(last.next + spacing, now + spacing / 2);
        for(const { place, source } of users){ Object.assign(source, { next, cost: costOf(purse.used) }); place.changed = true; }
        if(error) return { address, bytes: null, changed: [], error: error.message };
        const { bytes, url: via, etag, modified } = answer;
        const hash = bytes ? shortHash(bytes) : last.hash;
        const version = bytes ? { via, etag, modified } : { via: last.via, etag: last.etag, modified: last.modified };
        for(const { source } of users) if(source.hash === hash) Object.assign(source, version, { at: now });
        return { ...answer, address, changed: users.filter(({ source }) => source.hash !== hash) };
    }
}

module.exports = { Recheck, HOUR, DAY, shortHash };
