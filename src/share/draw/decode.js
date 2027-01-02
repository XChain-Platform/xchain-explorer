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
 * XChain Explorer - link card pictures: decoding and sizing a picture
 *
 * Runs in the drawing worker only. The decoder is Rust in WebAssembly and has
 * no way to reach the network or the disk.
 *
 ********************************************************************/

'use strict';

const zlib = require('zlib');
const photon = require('@silvia-odwyer/photon-node');
const { inspectPicture } = require('./inspect');

const TRIANGLE = 2;
const CATMULL_ROM = 3;
// Larger pictures are made smaller inside the decoder first, which saves most of the memory.
const WORKING_PIXELS = 1_500_000;
// After a picture of this size the worker is replaced, because its memory never shrinks.
const HEAVY_PIXELS = 6_000_000;
const PIXEL_ART_SIDE = 128;
const PIXEL_ART_COLOURS = 256;

const crcTable = new Uint32Array(256).map((_, n) => {
    let c = n;
    for (let k = 0; k < 8; k += 1) c = c & 1 ? 0xedb88320 ^ (c >>> 1) : c >>> 1;
    return c >>> 0;
});

function pngChunk(name, body) {
    const out = Buffer.alloc(body.length + 12);
    out.writeUInt32BE(body.length, 0);
    out.write(name, 4, 'latin1');
    body.copy(out, 8);
    let crc = 0xffffffff;
    for (let i = 4; i < out.length - 4; i += 1) crc = crcTable[(crc ^ out[i]) & 255] ^ (crc >>> 8);
    out.writeUInt32BE((crc ^ 0xffffffff) >>> 0, out.length - 4);
    return out;
}

/** Packs plain pixels as a PNG. The drawing library takes them no other way, and there speed counts more than size. */
function toPng({ data, width, height }, level = 1) {
    const head = Buffer.alloc(13);
    head.writeUInt32BE(width, 0);
    head.writeUInt32BE(height, 4);
    head[8] = 8;
    head[9] = 6;
    const rows = Buffer.alloc((width * 4 + 1) * height);
    const source = Buffer.from(data.buffer, data.byteOffset, data.length);
    for (let y = 0; y < height; y += 1) source.copy(rows, y * (width * 4 + 1) + 1, y * width * 4, (y + 1) * width * 4);
    return Buffer.concat([
        Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]),
        pngChunk('IHDR', head),
        pngChunk('IDAT', zlib.deflateSync(rows, { level })),
        pngChunk('IEND', Buffer.alloc(0)),
    ]);
}

// Every source pixel counts by the area it covers, so a shrunk picture neither flickers nor gets dark edges.
function shrinkLines(source, lineLength, lines, newLength, byColumn) {
    const step = byColumn ? lines : 1;
    const stride = byColumn ? 1 : lineLength;
    const out = new Float32Array(newLength * lines * 4);
    const ratio = lineLength / newLength;
    for (let n = 0; n < newLength; n += 1) {
        const from = n * ratio;
        const to = Math.min(lineLength, from + ratio);
        for (let s = Math.floor(from); s < to; s += 1) {
            const share = (Math.min(to, s + 1) - Math.max(from, s)) / ratio;
            for (let line = 0; line < lines; line += 1) {
                const a = (s * step + line * stride) * 4;
                const b = byColumn ? (n * lines + line) * 4 : (line * newLength + n) * 4;
                for (let c = 0; c < 4; c += 1) out[b + c] += source[a + c] * share;
            }
        }
    }
    return out;
}

function shrink({ data, width, height }, newWidth, newHeight) {
    const weighted = new Float32Array(data.length);
    for (let i = 0; i < data.length; i += 4) {
        const alpha = data[i + 3] / 255;
        weighted[i] = data[i] * alpha;
        weighted[i + 1] = data[i + 1] * alpha;
        weighted[i + 2] = data[i + 2] * alpha;
        weighted[i + 3] = data[i + 3];
    }
    const narrow = shrinkLines(weighted, width, height, newWidth, false);
    const small = shrinkLines(narrow, height, newWidth, newHeight, true);
    const out = new Uint8ClampedArray(small.length);
    for (let i = 0; i < small.length; i += 4) {
        const alpha = small[i + 3] / 255 || 1;
        out[i] = small[i] / alpha;
        out[i + 1] = small[i + 1] / alpha;
        out[i + 2] = small[i + 2] / alpha;
        out[i + 3] = small[i + 3];
    }
    return { data: out, width: newWidth, height: newHeight };
}

function repeatPixels({ data, width, height }, times) {
    const from = new Uint32Array(data.slice().buffer);
    const out = new Uint32Array(width * height * times * times);
    for (let y = 0; y < height * times; y += 1) {
        for (let x = 0; x < width * times; x += 1) {
            out[y * width * times + x] = from[Math.floor(y / times) * width + Math.floor(x / times)];
        }
    }
    return { data: new Uint8ClampedArray(out.buffer), width: width * times, height: height * times };
}

function turnPixels(picture, turn) {
    if (!turn || turn === 1) return picture;
    const { data, width, height } = picture;
    const from = new Uint32Array(data.slice().buffer);
    const swap = turn >= 5;
    const newWidth = swap ? height : width;
    const newHeight = swap ? width : height;
    const out = new Uint32Array(from.length);
    for (let y = 0; y < newHeight; y += 1) {
        for (let x = 0; x < newWidth; x += 1) {
            let sx = swap ? y : x;
            let sy = swap ? x : y;
            if ([2, 3, 7, 8].includes(turn)) sx = width - 1 - sx;
            if ([3, 4, 6, 7].includes(turn)) sy = height - 1 - sy;
            out[y * newWidth + x] = from[sy * width + sx];
        }
    }
    return { data: new Uint8ClampedArray(out.buffer), width: newWidth, height: newHeight };
}

function isPixelArt(type, { data, width, height }) {
    if (type === 'image/jpeg' || Math.max(width, height) > PIXEL_ART_SIDE) return false;
    const colours = new Set(new Uint32Array(data.slice().buffer));
    return colours.size <= PIXEL_ART_COLOURS;
}

function pixelsOf(image) {
    return { data: new Uint8ClampedArray(image.get_raw_pixels()), width: image.get_width(), height: image.get_height() };
}

function resized(image, width, height, filter) {
    const copy = photon.resize(image, width, height, filter);
    try {
        return pixelsOf(copy);
    } finally {
        copy.free();
    }
}

/**
 * Decodes the first frame of a picture and brings it to the largest size that
 * fits the box, in its own shape.
 *
 * @param {Uint8Array} bytes
 * @param {{width: number, height: number}} box
 * @returns {{data: Uint8ClampedArray, width: number, height: number, heavy: boolean}|{problem: string, heavy: boolean}}
 */
function decodePicture(bytes, box) {
    const header = inspectPicture(bytes);
    if (header.problem) return { problem: header.problem, heavy: false };
    const pixels = header.width * header.height;
    const heavy = pixels > HEAVY_PIXELS;
    let image;
    try {
        image = photon.PhotonImage.new_from_byteslice(bytes);
        const width = image.get_width();
        const height = image.get_height();
        if (width !== header.width || height !== header.height) return { problem: 'size-does-not-match', heavy: true };
        const swap = (header.turn || 1) >= 5;
        const fit = Math.min((swap ? box.height : box.width) / width, (swap ? box.width : box.height) / height);
        const newWidth = Math.max(1, Math.round(width * fit));
        const newHeight = Math.max(1, Math.round(height * fit));
        let picture;
        if (fit < 1) {
            const working = Math.sqrt(WORKING_PIXELS / pixels);
            picture = pixels > WORKING_PIXELS
                ? resized(image, Math.max(newWidth, Math.round(width * working)), Math.max(newHeight, Math.round(height * working)), TRIANGLE)
                : pixelsOf(image);
            picture = shrink(picture, newWidth, newHeight);
        } else {
            picture = pixelsOf(image);
            if (isPixelArt(header.type, picture)) picture = repeatPixels(picture, Math.max(1, Math.floor(fit)));
            else if (fit > 1) picture = resized(image, newWidth, newHeight, CATMULL_ROM);
        }
        if (!hasInk(picture.data)) return { problem: 'nothing-to-see', heavy };
        return { ...turnPixels(picture, header.turn), heavy };
    } catch {
        // A failed decode can leave the decoder's memory in an unknown state, so the worker is replaced.
        return { problem: 'cannot-be-read', heavy: true };
    } finally {
        try { image?.free(); } catch { /* the worker is replaced */ }
    }
}

function hasInk(data) {
    for (let i = 3; i < data.length; i += 4) if (data[i] > 8) return true;
    return false;
}

/**
 * Packs the finished drawing as JPEG and lowers the quality until it is small enough.
 *
 * @param {Uint8Array} data opaque RGBA pixels
 */
function toJpeg(data, width, height, maxBytes) {
    const image = new photon.PhotonImage(data, width, height);
    try {
        for (const quality of [92, 86, 78, 70, 60, 50, 38, 25, 12]) {
            const bytes = image.get_bytes_jpeg(quality);
            if (bytes.length <= maxBytes) return Buffer.from(bytes);
        }
    } finally {
        image.free();
    }
    throw new Error('the drawing does not fit the size limit');
}

module.exports = { decodePicture, shrink, toPng, toJpeg };
