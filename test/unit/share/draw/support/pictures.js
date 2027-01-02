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
 * Pictures for the link card tests, built byte by byte: whole ones, and ones
 * whose header says something else than their content.
 *
 ********************************************************************/

'use strict';

const photon = require('@silvia-odwyer/photon-node');
const { toPng } = require('../../../../../src/share/draw/decode');

/** Plain pixels from a function (x, y) => [r, g, b, a]. */
function pixels(width, height, paint) {
    const data = new Uint8ClampedArray(width * height * 4);
    for (let y = 0; y < height; y += 1) for (let x = 0; x < width; x += 1) data.set(paint(x, y), (y * width + x) * 4);
    return { data, width, height };
}

const png = (width, height, paint) => toPng(pixels(width, height, paint));

function encoded(width, height, paint, how) {
    const { data } = pixels(width, height, paint);
    const image = new photon.PhotonImage(new Uint8Array(data.buffer), width, height);
    const bytes = Buffer.from(how(image));
    image.free();
    return bytes;
}
const jpeg = (width, height, paint) => encoded(width, height, paint, (image) => image.get_bytes_jpeg(95));
const webp = (width, height, paint) => encoded(width, height, paint, (image) => image.get_bytes_webp());

// Writes codes without compression: a clear code before the table would grow.
function gifFrame(width, height, colour) {
    const bits = [];
    const put = (code) => { for (let i = 0; i < 3; i += 1) bits.push((code >> i) & 1); };
    for (let i = 0; i < width * height; i += 1) { if (i % 2 === 0) put(4); put(colour); }
    put(5);
    const body = Buffer.alloc(Math.ceil(bits.length / 8));
    bits.forEach((bit, i) => { body[i >> 3] |= bit << (i & 7); });
    const head = Buffer.alloc(10);
    head[0] = 0x2c;
    head.writeUInt16LE(width, 5);
    head.writeUInt16LE(height, 7);
    const blocks = [];
    for (let i = 0; i < body.length; i += 255) { const part = body.subarray(i, i + 255); blocks.push(Buffer.from([part.length]), part); }
    return Buffer.concat([head, Buffer.from([2]), ...blocks, Buffer.from([0])]);
}

/** A moving GIF: one frame for each colour number (0 red, 1 green, 2 blue, 3 white). */
function gif(width, height, colours) {
    const head = Buffer.alloc(13);
    head.write('GIF89a', 0, 'latin1');
    head.writeUInt16LE(width, 6);
    head.writeUInt16LE(height, 8);
    head[10] = 0x81;
    const table = Buffer.from([255, 0, 0, 0, 255, 0, 0, 0, 255, 255, 255, 255]);
    const pause = Buffer.from([0x21, 0xf9, 4, 0, 10, 0, 0, 0]);
    return Buffer.concat([head, table, ...colours.flatMap((c) => [pause, gifFrame(width, height, c)]), Buffer.from([0x3b])]);
}

module.exports = { pixels, png, jpeg, webp, gif };
