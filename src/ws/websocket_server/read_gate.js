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
 * Process-wide WebSocket database-read concurrency gate.
 ********************************************************************/

'use strict';

class ReadGate {
    constructor(limit, waitMs) {
        this.limit = Number.isFinite(limit) && limit > 0 ? Math.floor(limit) : 0;
        this.waitMs = Number.isFinite(waitMs) && waitMs >= 0 ? waitMs : 5000;
        this.inFlight = 0;
        this.waiting = 0;
        this.timedOut = 0;
        this.queue = [];
    }

    getStats() {
        return {
            limit: this.limit,
            in_flight: this.inFlight,
            waiting: this.waiting,
            timed_out: this.timedOut
        };
    }

    async run(work) {
        if (this.limit <= 0) return work();
        const release = await this.acquire();
        try { return await work(); }
        finally { release(); }
    }

    acquire() {
        if (this.inFlight < this.limit) {
            this.inFlight++;
            return Promise.resolve(this.releaseFn());
        }
        return new Promise((resolve, reject) => {
            const waiter = { resolve, reject, timer: null };
            this.waiting++;
            waiter.timer = setTimeout(() => this.timeout(waiter), this.waitMs);
            if (typeof waiter.timer.unref === 'function') waiter.timer.unref();
            this.queue.push(waiter);
        });
    }

    timeout(waiter) {
        const index = this.queue.indexOf(waiter);
        if (index < 0) return;
        this.queue.splice(index, 1);
        this.waiting--;
        this.timedOut++;
        const error = new Error('WebSocket database read gate timed out');
        error.code = 'WS_READ_TIMEOUT';
        waiter.reject(error);
    }

    releaseFn() {
        let released = false;
        return () => {
            if (released) return;
            released = true;
            this.inFlight--;
            const waiter = this.queue.shift();
            if (!waiter) return;
            clearTimeout(waiter.timer);
            this.waiting--;
            this.inFlight++;
            waiter.resolve(this.releaseFn());
        };
    }
}

module.exports = ReadGate;
