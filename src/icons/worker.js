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
 * XChain Explorer - the icon worker
 *
 * Looks at every token in rounds of a few minutes, and fetches a picture when its
 * token is new or says something else, or when a file behind its icon changed, which
 * recheck.js asks once an hour. No request leaves without room in hour_budget.js. It
 * writes only into the icon folder.
 *
 * An icon goes away only when the chain or an intact info file says so. Whatever
 * fails on the way to a picture leaves the last good icon where it is.
 *
 ********************************************************************/

'use strict';

const { placeOf, markOf } = require('./names.js');
const { HourBudget } = require('./hour_budget.js');
const { Recheck, HOUR, DAY, shortHash } = require('./recheck.js');
const { findIcon } = require('./find.js');
const { resolveDescriptionToSource } = require('./resolver.js');

const MINUTE = 60 * 1000;
const LIMITS = {
    roundMs:   5 * MINUTE,     // from one walk over the tokens to the next
    retryMs:   [HOUR, 6 * HOUR],   // after the first and second failure; then once a day
    tokenMs:   MINUTE,         // all the time one token gets
    saveMs:    MINUTE,
    lanes:     4,              // tokens at a time
    perHost:   2               // of them, from one server
};

// Another number here draws every icon anew, for a change in how they are drawn.
const DRAWING = 1;

// The server a description leads to first, or a word for what needs no server.
function hostOf(description){
    try { return new URL(resolveDescriptionToSource(description).url).hostname; } catch(_){ return ''; }
}

class IconWorker {
    /**
     * @param {object} parts chain (tokens and files), outside (fetches), drawer, store, plain (the
     *        tokens that keep the default logo)
     */
    constructor(parts, { log = null, now = Date.now, limits = {} } = {}){
        Object.assign(this, parts, { log, now, limits: { ...LIMITS, ...limits }, places: new Map(), looking: new Set(), stopped: false });
        this.budget = new HourBudget({ outside: this.outside, notes: this.store.fetches, now, log }, { ...limits, roundMs: this.limits.roundMs });
        this.recheck = new Recheck({ chain: this.chain, budget: this.budget, now }, limits);
    }

    note(level, event, fields){
        if(this.log) this.log[level](event, fields);
    }

    async place({ coin, base, network }){
        if(!this.places.has(coin)){
            const name = placeOf(base, network);
            const tokens = await this.store.load(name);
            await this.store.sweep(name, tokens);
            this.places.set(coin, { coin, name, tokens, said: new Map(), changed: false });
        }
        return this.places.get(coin);
    }

    // ------------------------------------------------------------- finding work

    // One walk over all tokens of a place. It writes down what each says; fetching comes later.
    async walk(place){
        const said = new Map();
        let seen = 0;
        for await (const step of this.chain.tokens(place.coin)){
            seen += step.seen;
            for(const { tick, description } of step.tokens) said.set(tick, description);
            if(this.stopped) return;
        }
        // Only a walk that came to its end may say that a token names no picture any more.
        const silent = [...place.tokens.keys()].filter(tick => !said.has(tick));
        const today = silent.length ? await this.chain.descriptions(place.coin, silent) : new Map();
        for(const tick of silent){
            if(!today.has(tick)) continue;
            if(resolveDescriptionToSource(today.get(tick))) said.set(tick, today.get(tick));
            else this.drop(place, tick);
        }
        await this.applyList(place, said);
        place.said = said;
        this.note('info', 'ICON_WALK', { coin: place.coin, seen, with_picture: said.size });
    }

    // The list of tokens that keep the default logo can change at any time.
    async applyList(place, said){
        if(this.plain.known && !await this.plain.known()) throw new Error('the list of tokens with the default logo cannot be read');
        for(const tick of said.keys()){
            const plain = await this.plain.has(place.coin, tick);
            const token = place.tokens.get(tick);
            if(plain && !(token && token.plain)) this.set(place, tick, { plain: true });
            if(!plain && token && token.plain) this.drop(place, tick);
        }
    }

    set(place, tick, token){
        place.tokens.set(tick, token);
        place.changed = true;
    }

    drop(place, tick){
        place.tokens.delete(tick);
        place.changed = true;
    }

    // Everything that is due: first new tokens and new descriptions, then what waits longest of the rest.
    due(){
        const now = this.now();
        const jobs = [];
        for(const place of this.places.values()){
            for(const [tick, description] of place.said){
                const token = place.tokens.get(tick);
                if(token && token.plain) continue;
                const fresh = !token || token.said !== shortHash(description);
                const redraw = !fresh && token.picture && !token.picture.startsWith(`${DRAWING}:`);
                // A token whose file changed has the time of that, one that failed the time of the next try.
                if(fresh || redraw || token.next <= now)
                    jobs.push({ place, tick, description, host: hostOf(description), fresh, next: fresh || redraw ? 0 : token.next });
            }
        }
        for(const address of this.recheck.due(this.places))
            jobs.push({ address, host: address.last.file ? '' : new URL(address.last.address).hostname, fresh: false, next: address.last.next });
        return jobs.sort((a, b) => b.fresh - a.fresh || a.next - b.next);
    }

    // ------------------------------------------------------------- one token

    // What became of it, or null when the hour has no room: then nothing changes and it stays due.
    async look({ place, tick, description, fresh = false }, given = null){
        const before = place.tokens.get(tick) || {};
        const until = performance.now() + this.limits.tokenMs;
        let picture = null;
        const trail = this.recheck.trail(place, until, given, fresh);
        const tools = {
            madeFrom: before.mark ? before.from : null,
            fetch: trail.fetch,
            file: trail.file,
            make: async (bytes) => {
                picture = `${DRAWING}:${shortHash(bytes)}`;
                // The same bytes as last time make the same icon.
                return before.mark && before.picture === picture ? null : this.drawer.draw(bytes);
            }
        };
        const token = { said: shortHash(description), at: this.now() };
        try {
            const found = await findIcon(description, tools);
            const mark = found.icon ? markOf(found.icon.large) : before.mark;
            if(found.icon) await this.store.putIcon(place.name, tick, mark, found.icon);
            if(found.none) Object.assign(token, { none: found.none });
            else Object.assign(token, { from: found.from, picture, mark, ...(found.failure ? { passed: found.failure } : {}) });
            token.sources = trail.sources(true);
        } catch(error){
            if(error.notNow) return null;
            const fails = (before.said === token.said && before.fails || 0) + 1;
            const { mark, from, picture: made } = before;
            Object.assign(token, { ...(mark ? { mark, from, picture: made } : {}), fails, error: String(error.message).slice(0, 200), sources: trail.sources(false) });
            token.next = token.at + (this.limits.retryMs[fails - 1] || DAY);
        }
        this.set(place, tick, token);
        return token;
    }

    // One look, and what became of it. A token two of whose files changed is looked at once.
    async lookAt(job, done, given){
        const name = `${job.place.name} ${job.tick}`;
        if(this.looking.has(name)) return;
        this.looking.add(name);
        try {
            const token = await this.look(job, given);
            if(!token) done.left++;
            else done.looked++;
            if(token && token.error) done.failed++;
        } finally {
            this.looking.delete(name);
        }
    }

    // Ask one address again, and look anew at every token whose icon came from something else.
    async check(address, done, end){
        const answer = await this.recheck.ask(address, performance.now() + this.limits.tokenMs);
        if(!answer) return void done.left++;
        done.asked++;
        if(answer.error) done.silent++;
        // Written down first: what this round has no time for is due in the next one.
        for(const { place, tick } of answer.changed) this.set(place, tick, { ...place.tokens.get(tick), next: this.now() });
        for(const { place, tick } of answer.changed){
            if(this.stopped || this.now() >= end || !this.budget.may(false)) return;
            await this.lookAt({ place, tick, description: place.said.get(tick) }, done, answer);
        }
    }

    // Work through the jobs, a few at a time, until none is left or the next walk is due.
    async fetchAll(jobs, end){
        const busy = new Map();
        const done = { asked: 0, silent: 0, looked: 0, failed: 0, left: 0 };
        let savedAt = this.now();
        this.budget.newLeft = jobs.filter(({ host, fresh }) => host && fresh).length;
        const lane = async () => {
            while(!this.stopped && this.now() < end){
                const at = jobs.findIndex(({ host, fresh }) => !host || ((busy.get(host) || 0) < this.limits.perHost && this.budget.may(fresh)));
                if(at < 0) return;
                const [job] = jobs.splice(at, 1);
                if(job.host && job.fresh) this.budget.newLeft--;
                busy.set(job.host, (busy.get(job.host) || 0) + 1);
                try {
                    await (job.address ? this.check(job.address, done, end) : this.lookAt(job, done));
                } finally {
                    busy.set(job.host, busy.get(job.host) - 1);
                }
                if(this.now() - savedAt >= this.limits.saveMs){
                    savedAt = this.now();
                    await this.save();
                }
            }
        };
        await Promise.all(Array.from({ length: this.limits.lanes }, lane));
        return done;
    }

    // ------------------------------------------------------------- rounds

    // One after the other: two lanes may reach the end of a minute together.
    save(){
        this.saving = (this.saving || Promise.resolve()).catch(() => {}).then(async () => {
            for(const place of this.places.values()){
                if(!place.changed) continue;
                place.changed = false;
                try {
                    await this.store.save(place.name, place.tokens);
                } catch(error){
                    place.changed = true;
                    throw error;
                }
            }
        });
        return this.saving;
    }

    /** One walk over every place, then the pictures that are due until the next walk. */
    async round(){
        const started = this.now();
        this.budget.startRound();
        for(const description of this.chain.places()){
            if(this.stopped) return null;
            try {
                await this.walk(await this.place(description));
            } catch(error){
                this.note('error', 'ICON_WALK_FAILED', { coin: description.coin, err: error.message });
            }
        }
        const jobs = this.due();
        // Only now the limit of this hour is known.
        await this.budget.open();
        const waiting = jobs.length;
        const done = await this.fetchAll(jobs, started + this.limits.roundMs);
        await this.save();
        for(const place of this.places.values()) await this.store.sweep(place.name, place.tokens);
        const icons = [...this.places.values()].reduce((sum, { tokens }) => sum + [...tokens.values()].filter(({ mark }) => mark).length, 0);
        const result = { due: waiting, ...done, left: done.left + jobs.length, icons };
        this.note('info', 'ICON_ROUND', { ...result, requests_last_hour: this.budget.used(), ms: this.now() - started });
        return result;
    }

    /** Rounds without end, until stop(). */
    async run(){
        while(!this.stopped){
            const started = this.now();
            try {
                await this.round();
            } catch(error){
                this.note('error', 'ICON_ROUND_FAILED', { err: error.message });
            }
            const rest = Math.max(1000, started + this.limits.roundMs - this.now());
            if(!this.stopped) await new Promise((resolve) => { this.wake = resolve; this.timer = setTimeout(resolve, rest); });
        }
    }

    async stop(){
        this.stopped = true;
        clearTimeout(this.timer);
        if(this.wake) this.wake();
        await this.budget.close();
        await this.save();
        await this.drawer.close();
    }
}

module.exports = { IconWorker, LIMITS };
