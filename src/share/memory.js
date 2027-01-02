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
 *
 **********************************************************************
 *
 * XChain Explorer - how much memory the link previews may take
 *
 * Names, descriptions, addresses and pictures are written by anyone, so everything
 * remembered here is limited in bytes and weighed whole: its key, its texts and its
 * pictures. deploy/README.md names the sum of the limits.
 *
 ********************************************************************/

'use strict';

const crypto = require('crypto');
const { LRUCache } = require('lru-cache');

const MB = 1024 * 1024;
const LIMITS = Object.freeze({
    pages:       16 * MB,
    given:       48 * MB,   // what every known card says, and pictures written into descriptions
    numbers:      4 * MB,
    short:       32 * MB,
    unusable:     4 * MB,
    broken:       4 * MB,
    drawings:    64 * MB,   // cards and pictures waiting to be drawn
    recent:      32 * MB,   // pictures from outside servers
    failed:       4 * MB,
    fetching:    44 * MB,   // eight pictures of 5 MB, and the addresses that wait
    asking:       1 * MB,   // at most 112 questions at a time
    fileNames:   32 * MB,   // two folders of MAX_FILES in store.js
    clients:      8 * MB,   // 10,000 of them
    plainTokens: 16 * MB,   // a list of 1 MB, as it is once read
    drawQueue:   25 * MB,   // five copies of 5 MB in draw_card.js
    characters:   4 * MB    // MAX_KNOWN in draw/fonts.js, for every font
});
// What a memory needs for an entry beside its key and its value.
const ENTRY_BYTES = 256;

// The most bytes a value takes. A small Buffer can hold on to a larger block, so the
// block counts; what is reached twice counts once.
function weigh(value, seen = new Set()){
    if(typeof value === 'string') return 32 + 2 * value.length;
    if(value === null || typeof value !== 'object') return 8;
    const held = ArrayBuffer.isView(value) ? value.buffer : value;
    if(seen.has(held)) return 8;
    seen.add(held);
    if(held !== value) return 200 + held.byteLength;
    return Object.values(value).reduce((sum, part) => sum + 24 + weigh(part, seen), 64);
}

/** A memory of so many bytes; the entry not used for the longest time goes first. */
function memory(bytes, options = {}){
    return new LRUCache({ ...options, maxSize: bytes, sizeCalculation: (value, key) => ENTRY_BYTES + weigh(key) + weigh(value) });
}

// Counts what running work holds, and refuses work there is no room for.
class Room {
    constructor(bytes){
        Object.assign(this, { bytes, used: 0, parts: new Map() });
    }

    hold(name, value){
        const before = this.parts.get(name) || 0;
        const size = ENTRY_BYTES + weigh(name) + weigh(value);
        if(this.used - before + size > this.bytes) throw Object.assign(new Error('share: busy'), { code: 'SHARE_BUSY' });
        this.parts.set(name, size);
        this.used += size - before;
    }

    free(name){
        this.used -= this.parts.get(name) || 0;
        this.parts.delete(name);
    }
}

// A short key for a text of any length.
const digest = (text) => crypto.createHash('sha256').update(String(text)).digest('hex');

// A part of a long text keeps all of it in memory. This copy does not.
const ownText = (text) => Buffer.from(String(text)).toString();

module.exports = { LIMITS, memory, Room, digest, ownText };
