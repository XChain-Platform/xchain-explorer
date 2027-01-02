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
 * XChain Explorer - drawing an icon, in a thread of its own
 *
 * Decodes one picture with the decoder of the link cards, fits it into a square
 * without cutting or stretching it, and packs it as PNG in two sizes.
 *
 ********************************************************************/

'use strict';

const { parentPort } = require('worker_threads');
const { decodePicture, shrink, toPng } = require('../share/draw/decode.js');
const { LARGE, SMALL } = require('./names.js');

// The picture in the middle of a square; what it does not cover stays transparent.
function onSquare({ data, width, height }, side){
    const square = new Uint8ClampedArray(side * side * 4);
    const left = Math.floor((side - width) / 2);
    const top = Math.floor((side - height) / 2);
    for(let y = 0; y < height; y++)
        square.set(data.subarray(y * width * 4, (y + 1) * width * 4), ((y + top) * side + left) * 4);
    return { data: square, width: side, height: side };
}

parentPort.on('message', (bytes) => {
    try {
        const picture = decodePicture(bytes, { width: LARGE, height: LARGE });
        if(picture.problem) return parentPort.postMessage({ problem: picture.problem, heavy: picture.heavy });
        const square = onSquare(picture, LARGE);
        parentPort.postMessage({
            large: new Uint8Array(toPng(square, 9)), small: new Uint8Array(toPng(shrink(square, SMALL, SMALL), 9)), heavy: picture.heavy
        });
    } catch(error){
        parentPort.postMessage({ problem: String((error && error.message) || error).slice(0, 200), heavy: true });
    }
});
