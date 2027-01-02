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
 * Stands in for the drawing worker: hangs, dies or answers as the title says.
 *
 ********************************************************************/

'use strict';

const { parentPort } = require('worker_threads');

let running = 0;

parentPort.on('message', ({ card }) => {
    const answer = (text) => parentPort.postMessage({ bytes: new Uint8Array(Buffer.from(text)), picture: 'none', heavy: false });
    if (card.title === 'hang') for (;;);
    if (card.title === 'die') process.exit(3);
    if (card.title === 'throw') throw new Error('broken');
    if (card.title === 'fail') { parentPort.postMessage({ problem: 'no' }); return; }
    if (!card.title.startsWith('slow')) { answer(card.title); return; }
    running += 1;
    const seen = running;
    setTimeout(() => { running -= 1; answer(`${card.title}:${seen}`); }, 60);
});
