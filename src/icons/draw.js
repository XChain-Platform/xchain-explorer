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
 * XChain Explorer - one picture after the other into the drawing thread
 *
 * A drawing that takes too long is ended together with its thread, and a thread
 * that had a large picture is replaced, because its memory never shrinks.
 *
 ********************************************************************/

'use strict';

const path = require('path');
const { Worker } = require('worker_threads');
const { inspectPicture } = require('../share/draw/inspect.js');

const DRAW_MS = 15 * 1000;
const DRAWS_PER_THREAD = 200;
const THREAD = path.join(__dirname, 'draw_thread.js');

class IconDrawer {
    constructor({ thread = THREAD, drawMs = DRAW_MS } = {}){
        Object.assign(this, { thread, drawMs, worker: null, drawn: 0, last: Promise.resolve() });
    }

    async close(){
        const worker = this.worker;
        this.worker = null;
        this.drawn = 0;
        if(worker) await worker.terminate();
    }

    async drawNow(bytes){
        const worker = this.worker = this.worker || new Worker(this.thread, { env: {}, argv: [], execArgv: [], resourceLimits: { maxOldGenerationSizeMb: 256 } });
        let timer;
        const answer = await new Promise((resolve) => {
            const end = (problem) => resolve({ problem, heavy: true });
            timer = setTimeout(end, this.drawMs, 'drawing took too long');
            worker.once('message', resolve);
            worker.once('error', (error) => end(error.message));
            worker.once('exit', () => end('the drawing thread ended'));
            worker.postMessage(Uint8Array.from(bytes));
        });
        clearTimeout(timer);
        for(const event of ['message', 'error', 'exit']) worker.removeAllListeners(event);
        worker.on('error', () => {});
        if(answer.heavy || ++this.drawn >= DRAWS_PER_THREAD) await this.close();
        if(answer.problem) throw new Error(`picture refused: ${answer.problem}`);
        return { large: Buffer.from(answer.large), small: Buffer.from(answer.small) };
    }

    /**
     * @param {Buffer} bytes a stranger's picture
     * @returns {Promise<{large: Buffer, small: Buffer}>} two PNGs; throws when it cannot be drawn
     */
    draw(bytes){
        const { problem } = inspectPicture(bytes);
        if(problem) return Promise.reject(new Error(`picture refused: ${problem}`));
        const turn = this.last.then(() => this.drawNow(bytes));
        this.last = turn.catch(() => {});
        return turn;
    }
}

module.exports = { IconDrawer };
