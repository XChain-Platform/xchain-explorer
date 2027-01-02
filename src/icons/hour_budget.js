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
 * XChain Explorer - how many requests the icon worker sends in an hour
 *
 * Every request to an outside server is counted here before it is sent: info files,
 * pictures, redirects, second tries and the questions whether a file changed. Any sixty
 * minutes hold at most 2,000 of them. Above 48,000 known addresses the limit is what
 * asking each of them once a day takes.
 *
 * New tokens go first. Everything else gets an even share of each round and leaves the
 * last 40 requests of the hour to them. What is refused stays due and comes later.
 *
 * The count outlives the program. Requests are written down in small lots before they are
 * used, so after a crash the count may be too high, but never too low. Without a count that
 * can be read, as on the very first start, the hour holds only what is kept for new tokens.
 *
 ********************************************************************/

'use strict';

const HOUR = 60 * 60 * 1000;
const HOURS_A_DAY = 24;
// forNew: kept for new tokens, and the most that one token gets for one look.
const LIMITS = { mostPerHour: 2000, forNew: 40, roundMs: 5 * 60 * 1000 };
// Four lanes with a request and its three redirects each need no more than the smaller number.
const LOT = 50;
const LOW = 20;

// This error says nothing about the file: whoever gets it changes nothing and comes again.
const notNow = (message) => Object.assign(new Error(message), { notNow: true });

class HourBudget {
    /**
     * @param {object} parts outside: the fetches; notes: load and save of the count, without
     *        which it is kept in memory only; now: the worker's clock
     */
    constructor({ outside, notes = null, now, log = null }, limits = {}){
        Object.assign(this, { outside, notes, now, log, limits: { ...LIMITS, ...limits }, at: null, ahead: 0, sent: 0, closed: false });
        this.plan(0, 0);
        this.startRound();
    }

    // The requests of the last hour, from before a restart too. A count that is missing or
    // damaged stands for a used hour, except for what is kept for new tokens. Comes after plan().
    async open(){
        if(this.at) return;
        const now = this.now();
        let known = { at: [], ahead: 0 };
        try {
            if(this.notes) known = await this.notes.load();
        } catch(error){
            known.ahead = this.perHour - this.limits.forNew;
            if(this.log) this.log.warn('ICON_COUNT_UNREADABLE', { err: error.message });
        }
        // A time from a wrong clock must not count for longer than an hour.
        const at = [...known.at.map(time => Math.min(Math.max(time, now - HOUR), now)), ...Array(known.ahead).fill(now)];
        if(this.notes) await this.notes.save({ at, ahead: 0 });
        this.at = at;
    }

    /**
     * The limit for so many known addresses, which take so many requests to ask once.
     *
     * @returns {number} the time from one question to the next about the same address
     */
    plan(addresses, requests){
        const { mostPerHour, forNew, roundMs } = this.limits;
        this.perHour = addresses <= mostPerHour * HOURS_A_DAY ? mostPerHour : Math.max(mostPerHour, Math.ceil(requests / HOURS_A_DAY) + forNew);
        this.share = Math.ceil((this.perHour - forNew) * Math.min(1, roundMs / HOUR));
        return Math.max(HOUR, requests / (this.perHour - forNew) * HOUR);
    }

    startRound(){
        Object.assign(this, { inRound: 0, newLeft: 0, newWaits: false, broken: false });
    }

    /** The requests of the last sixty minutes. */
    used(){
        const now = this.now();
        // A clock that was set back must not hold the hour full for longer than an hour.
        if(this.at.length && this.at[this.at.length - 1] > now) this.at = this.at.map(at => Math.min(at, now));
        while(this.at.length && this.at[0] <= now - HOUR) this.at.shift();
        return this.at.length;
    }

    /** Whether one more request may be sent, for a new token or for anything else. */
    may(fresh){
        if(!this.at || this.closed || this.broken) return false;
        if(fresh) return this.used() < this.perHour;
        // newLeft: the new tokens of this round that no lane has taken up yet.
        return !this.newWaits && this.inRound < this.share && this.used() < this.perHour - this.limits.forNew * (1 + this.newLeft);
    }

    check(fresh, purse){
        if(purse.used >= this.limits.forNew) throw new Error('too many requests for one token');
        if(this.may(fresh)) return;
        // While a new token waits, nothing else is sent before it.
        if(fresh) this.newWaits = true;
        throw notNow('no request left in this hour');
    }

    spend(fresh, purse){
        this.check(fresh, purse);
        if(this.ahead <= 0 && this.notes) throw notNow('the next requests are not written down yet');
        this.at.push(this.now());
        this.ahead--;
        this.sent++;
        this.inRound++;
        purse.used++;
    }

    async writeLot(){
        const { sent } = this;
        try {
            await this.notes.save({ at: [...this.at], ahead: LOT });
            // What was sent meanwhile is not in this note.
            this.ahead = LOT - (this.sent - sent);
        } catch(error){
            this.broken = true;
            if(this.log) this.log.error('ICON_COUNT_UNWRITTEN', { err: error.message });
            throw notNow('the count cannot be written');
        } finally {
            this.writing = null;
        }
    }

    async pay(fresh, purse){
        this.check(fresh, purse);
        if(this.notes && this.ahead < LOW) await (this.writing = this.writing || this.writeLot());
        this.spend(fresh, purse);
    }

    /**
     * Fetch an address as outside.js does, and count every request it takes.
     *
     * @param {object} purse used: how many requests this look or question has sent so far
     * @throws an error with notNow when the hour has no room
     */
    async get(address, options, { fresh = false, purse = { used: 0 } } = {}){
        await this.pay(fresh, purse);
        return this.outside.get(address, { ...options, more: () => this.pay(fresh, purse), redirect: () => this.spend(fresh, purse) });
    }

    /** No request after this one. The exact count is written for the next start. */
    async close(){
        this.closed = true;
        if(this.writing) await this.writing.catch(() => {});
        if(this.at && this.notes) await this.notes.save({ at: this.at, ahead: 0 });
    }
}

module.exports = { HourBudget, HOUR };
