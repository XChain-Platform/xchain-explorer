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
 * XChain Explorer - link card pictures: checking a stranger's picture
 *
 * XChain Explorer - link card pictures
 *
 * drawCard(card) draws the picture of 1200 by 630 pixels an app shows beside a
 * pasted link. The work happens in one worker thread, so the server keeps
 * answering. One card is drawn at a time, a few may wait, and a drawing that
 * takes too long is ended together with its worker.
 *
 ********************************************************************/

'use strict';

const path = require('path');
const { Worker } = require('worker_threads');
const { inspectPicture } = require('./draw/inspect');

const DEFAULTS = {
    worker: path.join(__dirname, 'draw', 'worker.js'),
    maxWaiting: 4,
    waitMs: 5000,
    drawMs: 5000,
    idleMs: 30_000,
    drawsPerWorker: 200,
};

function failure(code, message) {
    return Object.assign(new Error(message), { code });
}

const text = (value, maxLength) => (value === null || value === undefined ? '' : String(value).slice(0, maxLength));

// Only plain short values cross over to the worker.
function plainCard(card) {
    const facts = Array.isArray(card.facts) ? card.facts.slice(0, 4).filter(Boolean) : [];
    return {
        kind: text(card.kind, 20),
        number: text(card.number, 20),
        coin: text(card.coin, 20),
        network: text(card.network, 20),
        chainName: text(card.chainName, 60),
        title: text(card.title, 800),
        description: text(card.description, 2400),
        status: text(card.status, 200),
        facts: facts.map((fact) => ({
            label: text(fact.label, 160),
            value: text(fact.value, 240),
            lock: typeof fact.lock === 'boolean' ? fact.lock : undefined,
        })),
    };
}

// Ends the worker and with it all memory the drawing took.
function endWorker(state) {
    const old = state.worker;
    state.worker = null;
    state.drawn = 0;
    clearTimeout(state.idleTimer);
    if (!old) return Promise.resolve();
    old.removeAllListeners();
    old.on('error', () => {});
    return old.terminate();
}

function startWorker(state) {
    const started = new Worker(state.settings.worker, { env: {}, argv: [], execArgv: [], stdout: true, stderr: true, resourceLimits: { maxOldGenerationSizeMb: 256 } });
    started.stdout.resume();
    started.stderr.resume();
    started.on('message', (answer) => finish(state, started, answer));
    started.on('error', (error) => finish(state, started, { problem: error.message, heavy: true }));
    started.on('exit', () => finish(state, started, { problem: 'the worker ended', heavy: true }));
    return started;
}

function finish(state, from, answer) {
    if (from !== state.worker) return;
    const job = state.current;
    state.current = null;
    state.drawn += 1;
    if (job) clearTimeout(job.timer);
    if (answer.heavy || answer.problem || state.drawn >= state.settings.drawsPerWorker) endWorker(state);
    if (job) {
        if (answer.problem) job.reject(failure('SHARE_DRAW_FAILED', `The card could not be drawn: ${answer.problem}`));
        else job.resolve({ bytes: Buffer.from(answer.bytes.buffer, answer.bytes.byteOffset, answer.bytes.length), type: 'image/jpeg', picture: job.problem || answer.picture });
    }
    next(state);
}

// Lets the process end while nothing is drawn, and ends the worker after a while.
function rest(state) {
    if (!state.worker) return;
    state.worker.unref();
    clearTimeout(state.idleTimer);
    state.idleTimer = setTimeout(() => endWorker(state), state.settings.idleMs);
    state.idleTimer.unref();
}

function next(state) {
    if (state.current) return;
    const job = state.waiting.shift();
    if (!job) {
        rest(state);
        return;
    }
    clearTimeout(job.timer);
    clearTimeout(state.idleTimer);
    state.current = job;
    job.timer = setTimeout(() => {
        state.current = null;
        endWorker(state);
        job.reject(failure('SHARE_DRAW_TIMEOUT', 'Drawing the card took too long'));
        next(state);
    }, state.settings.drawMs);
    try {
        state.worker = state.worker || startWorker(state);
        state.worker.ref();
        state.worker.postMessage({ card: job.card, picture: job.picture });
    } catch (error) {
        clearTimeout(job.timer);
        state.current = null;
        endWorker(state);
        job.reject(failure('SHARE_DRAW_FAILED', `The card could not be drawn: ${error.message}`));
        next(state);
    }
}

/**
 * Draws one card.
 *
 * A picture that cannot be used is left out; `picture` then says why.
 * Throws with code SHARE_DRAW_BUSY, SHARE_DRAW_TIMEOUT or SHARE_DRAW_FAILED.
 *
 * @param {object} state what the drawer remembers
 * @param {object} card the card of the facts lanes: kind, number, coin, network, chainName,
 *        title, description, facts [{label, value, lock?}], status, picture (Buffer or null)
 * @returns {Promise<{bytes: Buffer, type: 'image/jpeg', picture: string}>}
 */
async function drawWith(state, card) {
    const { settings, waiting } = state;
    if (!card || typeof card !== 'object') throw failure('SHARE_DRAW_FAILED', 'There is no card to draw');
    if (state.current && waiting.length >= settings.maxWaiting) throw failure('SHARE_DRAW_BUSY', 'Too many cards are waiting');
    const { problem } = inspectPicture(card.picture);
    return new Promise((resolve, reject) => {
        const job = {
            card: plainCard(card), picture: problem ? null : Uint8Array.from(card.picture), problem, resolve, reject, timer: null,
        };
        waiting.push(job);
        if (state.current) {
            job.timer = setTimeout(() => {
                waiting.splice(waiting.indexOf(job), 1);
                reject(failure('SHARE_DRAW_BUSY', 'The card waited too long for its turn'));
            }, settings.waitMs);
        }
        next(state);
    });
}

/**
 * Builds a drawer with its own worker and its own queue.
 *
 * @param {Partial<typeof DEFAULTS>} [options]
 */
function createDrawer(options = {}) {
    const state = { settings: { ...DEFAULTS, ...options }, waiting: [], worker: null, current: null, idleTimer: null, drawn: 0 };
    return { drawCard: (card) => drawWith(state, card), close: () => endWorker(state) };
}

const shared = createDrawer();

module.exports = { drawCard: shared.drawCard, closeDrawer: shared.close, createDrawer };
