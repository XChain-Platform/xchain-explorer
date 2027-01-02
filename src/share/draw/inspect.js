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
 * Reads type and size from the first bytes, without decoding anything. A file
 * that passes here may still be broken; decode.js deals with that.
 *
 ********************************************************************/

'use strict';

const MAX_BYTES = 5 * 1024 * 1024;
const MAX_PIXELS = 30_000_000;
const MAX_SIDE = 30_000;

const PNG_START = Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]);

function readPng(b) {
    if (b.length < 33 || b.toString('latin1', 12, 16) !== 'IHDR') return null;
    return { type: 'image/png', width: b.readUInt32BE(16), height: b.readUInt32BE(20) };
}

// Every frame header before the scan counts, so a second one cannot hide a larger size.
function readJpeg(b) {
    let width = 0;
    let height = 0;
    let turn = 1;
    let at = 2;
    while (at + 4 <= b.length) {
        if (b[at] !== 0xff) return null;
        const marker = b[at + 1];
        if (marker === 0xff) { at += 1; continue; }
        if (marker === 0x01 || (marker >= 0xd0 && marker <= 0xd7)) { at += 2; continue; }
        if (marker === 0xda || marker === 0xd9) break;
        const length = b.readUInt16BE(at + 2);
        if (length < 2 || at + 2 + length > b.length) return null;
        const isFrame = marker >= 0xc0 && marker <= 0xcf && ![0xc4, 0xc8, 0xcc].includes(marker);
        if (isFrame) {
            if (length < 8) return null;
            height = Math.max(height, b.readUInt16BE(at + 5));
            width = Math.max(width, b.readUInt16BE(at + 7));
        }
        if (marker === 0xe1) turn = readTurn(b.subarray(at + 4, at + 2 + length)) || turn;
        at += 2 + length;
    }
    return { type: 'image/jpeg', width, height, turn, cut: b.lastIndexOf(Buffer.from([0xff, 0xd9])) < at };
}

// Cameras store "turned" as a number from 1 to 8 in the EXIF block.
function readTurn(exif) {
    if (exif.length < 20 || exif.toString('latin1', 0, 6) !== 'Exif\0\0') return 0;
    const tiff = exif.subarray(6);
    const little = tiff.toString('latin1', 0, 2) === 'II';
    const u16 = (at) => (at + 2 > tiff.length ? 0 : little ? tiff.readUInt16LE(at) : tiff.readUInt16BE(at));
    const start = little ? tiff.readUInt32LE(4) : tiff.readUInt32BE(4);
    const count = Math.min(u16(start), 64);
    for (let i = 0; i < count; i += 1) {
        const entry = start + 2 + i * 12;
        if (u16(entry) !== 0x0112) continue;
        const value = u16(entry + 8);
        return value >= 1 && value <= 8 ? value : 0;
    }
    return 0;
}

// The first frame may claim more room than the screen around it.
function readGif(b) {
    if (b.length < 14) return null;
    let width = b.readUInt16LE(6);
    let height = b.readUInt16LE(8);
    let at = 13 + (b[10] & 0x80 ? 3 * 2 ** ((b[10] & 7) + 1) : 0);
    while (at < b.length && b[at] === 0x21) {
        at += 2;
        while (at < b.length && b[at] !== 0) at += b[at] + 1;
        at += 1;
    }
    if (at + 10 > b.length || b[at] !== 0x2c) return null;
    width = Math.max(width, b.readUInt16LE(at + 1) + b.readUInt16LE(at + 5));
    height = Math.max(height, b.readUInt16LE(at + 3) + b.readUInt16LE(at + 7));
    // Only the first frame is drawn, so only the first frame has to be whole.
    let end = at + 11 + (b[at + 9] & 0x80 ? 3 * 2 ** ((b[at + 9] & 7) + 1) : 0);
    while (end < b.length && b[end] !== 0) end += b[end] + 1;
    return { type: 'image/gif', width, height, cut: end >= b.length };
}

// The outer canvas and the picture inside carry their own sizes; the larger one counts.
function readWebp(b) {
    let width = 0;
    let height = 0;
    const grow = (w, h) => { width = Math.max(width, w); height = Math.max(height, h); };
    const walk = (from, to) => {
        let at = from;
        while (at + 8 <= to) {
            const name = b.toString('latin1', at, at + 4);
            const size = b.readUInt32LE(at + 4);
            const body = at + 8;
            if (name === 'VP8X' && body + 10 <= to) grow(b.readUIntLE(body + 4, 3) + 1, b.readUIntLE(body + 7, 3) + 1);
            if (name === 'VP8 ' && body + 10 <= to) grow(b.readUInt16LE(body + 6) & 0x3fff, b.readUInt16LE(body + 8) & 0x3fff);
            if (name === 'VP8L' && body + 5 <= to) {
                const bits = b.readUInt32LE(body + 1);
                grow((bits & 0x3fff) + 1, ((bits >>> 14) & 0x3fff) + 1);
            }
            if (name === 'ANMF' && body + 16 <= to) {
                grow(b.readUIntLE(body + 6, 3) + 1, b.readUIntLE(body + 9, 3) + 1);
                walk(body + 16, Math.min(to, body + size));
            }
            at = body + size + (size & 1);
        }
    };
    walk(12, b.length);
    return { type: 'image/webp', width, height, cut: b.length < 12 || b.readUInt32LE(4) + 8 > b.length };
}

function readHeader(b) {
    if (b.length >= 8 && b.subarray(0, 8).equals(PNG_START)) return readPng(b);
    if (b.length >= 4 && b[0] === 0xff && b[1] === 0xd8 && b[2] === 0xff) return readJpeg(b);
    const start = b.toString('latin1', 0, 12);
    if (start.startsWith('GIF87a') || start.startsWith('GIF89a')) return readGif(b);
    if (start.startsWith('RIFF') && start.endsWith('WEBP')) return readWebp(b);
    return undefined;
}

/**
 * Checks a picture before anything decodes it.
 *
 * @param {Uint8Array|null|undefined} bytes the file as it came
 * @returns {{type: string, width: number, height: number, turn?: number}|{problem: string}}
 */
function inspectPicture(bytes) {
    if (!(bytes instanceof Uint8Array) || bytes.length === 0) return { problem: 'none' };
    if (bytes.length > MAX_BYTES) return { problem: 'too-many-bytes' };
    const found = readHeader(Buffer.from(bytes.buffer, bytes.byteOffset, bytes.length));
    if (found === undefined) return { problem: 'unknown-type' };
    if (!found || !found.width || !found.height) return { problem: 'broken-header' };
    const tooLarge = found.width > MAX_SIDE || found.height > MAX_SIDE || found.width * found.height > MAX_PIXELS;
    if (tooLarge) return { problem: 'too-many-pixels' };
    // The decoder fills the missing part of a cut file with noise instead of refusing it.
    return found.cut ? { problem: 'cut-file' } : found;
}

module.exports = { inspectPicture, MAX_BYTES, MAX_PIXELS };
