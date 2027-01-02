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
 * XChain Explorer - link card pictures: the drawing worker
 *
 * One worker thread draws one card after the other. It gets plain values from
 * draw_card.js and answers with a finished JPEG. It opens no connection.
 *
 ********************************************************************/

'use strict';

const fs = require('fs');
const path = require('path');
const { parentPort } = require('worker_threads');
const { decodePicture, toJpeg } = require('./decode');
const { ready, render } = require('./engine');
const { CHAIN, GROUND, HEIGHT, LOGO, PICTURE_BOX, WIDTH, layOut } = require('./look');
const { dataAddress, placePicture } = require('./place');

const MAX_JPEG_BYTES = 290_000;
const IMAGES = path.join(__dirname, '..', '..', 'content', 'images');
const CHAIN_IMAGES = new Set(['bitcoin', 'dogecoin', 'litecoin'].flatMap((chain) => ['mainnet', 'testnet', 'regtest'].map((network) => `${chain}-${network}`)));

const marks = new Map();

// Our own small pictures are sized once and kept.
function mark(file, width, height) {
    if (!marks.has(file)) {
        const sized = decodePicture(fs.readFileSync(path.join(IMAGES, file)), { width, height });
        marks.set(file, sized.problem ? null : dataAddress(sized));
    }
    return marks.get(file);
}

function chainMark(card) {
    const name = `${card.chainName}-${card.network || 'mainnet'}`.toLowerCase();
    return CHAIN_IMAGES.has(name) ? mark(`${name}-500.png`, CHAIN.icon * 2, CHAIN.icon * 2) : null;
}

function draw(card, bytes) {
    const placed = bytes
        ? placePicture(bytes, { box: PICTURE_BOX, ground: GROUND, card: { width: WIDTH, height: HEIGHT } })
        : { picture: null, problem: 'none', heavy: false };
    const { svg, fonts } = layOut(card, placed.picture, { logo: mark('xchain-color-750.png', LOGO.width * 2, LOGO.height * 2), chain: chainMark(card) });
    return { jpeg: toJpeg(render(svg, fonts), WIDTH, HEIGHT, MAX_JPEG_BYTES), picture: placed.problem || 'drawn', heavy: placed.heavy };
}

parentPort.on('message', async ({ card, picture }) => {
    try {
        await ready;
        const { jpeg, picture: told, heavy } = draw(card, picture);
        const bytes = new Uint8Array(jpeg);
        parentPort.postMessage({ bytes, picture: told, heavy }, [bytes.buffer]);
    } catch (error) {
        parentPort.postMessage({ problem: String(error?.message || error).slice(0, 200) });
    }
});
