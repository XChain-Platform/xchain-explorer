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
 * XChain Explorer - link card pictures: the fonts
 *
 * Reads widths and covered characters straight from the font files, so the
 * layout knows before drawing what fits and what has no glyph.
 *
 ********************************************************************/

'use strict';

const fs = require('fs');
const path = require('path');

const FOLDER = path.join(__dirname, 'fonts');

// The order decides who draws a character that several fonts know.
const FILES = {
    medium: { file: 'InterDisplay-Medium.ttf', family: 'Inter Display', weight: 500 },
    semibold: { file: 'InterDisplay-SemiBold.ttf', family: 'Inter Display', weight: 600 },
    bold: { file: 'InterDisplay-Bold.ttf', family: 'Inter Display', weight: 700 },
    extrabold: { file: 'InterDisplay-ExtraBold.ttf', family: 'Inter Display', weight: 800 },
    hebrew: { file: 'NotoSansHebrew-Regular.ttf', family: 'Noto Sans Hebrew', weight: 400 },
    arabic: { file: 'NotoSansArabic-Regular.ttf', family: 'Noto Sans Arabic', weight: 400 },
    thai: { file: 'NotoSansThai-Regular.ttf', family: 'Noto Sans Thai', weight: 400 },
    devanagari: { file: 'NotoSansDevanagari-Regular.ttf', family: 'Noto Sans Devanagari', weight: 400 },
    cjk: { file: 'DroidSansFallbackFull.ttf', family: 'Droid Sans Fallback', weight: 400 },
    korean: { file: 'NanumGothic-Regular.ttf', family: 'NanumGothic', weight: 400 },
    symbols: { file: 'NotoSansSymbols2-Regular.ttf', family: 'Noto Sans Symbols 2', weight: 400 },
    emoji: { file: 'NotoEmoji-SemiBold.ttf', family: 'Noto Emoji', weight: 600 },
};
const OTHER_ALPHABETS = ['hebrew', 'arabic', 'thai', 'devanagari', 'cjk', 'korean', 'symbols', 'emoji'];

// A font forgets the characters it has looked up once there are so many.
const MAX_KNOWN = 4096;

const loaded = new Map();

function readTables(b) {
    const tables = {};
    for (let i = 0; i < b.readUInt16BE(4); i += 1) {
        const at = 12 + i * 16;
        tables[b.toString('latin1', at, at + 4)] = b.readUInt32BE(at + 8);
    }
    return tables;
}

function characterTable(b, cmap) {
    const found = {};
    for (let i = 0; i < b.readUInt16BE(cmap + 2); i += 1) {
        const at = cmap + b.readUInt32BE(cmap + 8 + i * 8);
        found[b.readUInt16BE(at)] = at;
    }
    return found[12] ? { at: found[12], format: 12 } : { at: found[4], format: 4 };
}

function glyphInGroups(b, at, code) {
    let low = 0;
    let high = b.readUInt32BE(at + 12) - 1;
    while (low <= high) {
        const middle = (low + high) >> 1;
        const group = at + 16 + middle * 12;
        if (code < b.readUInt32BE(group)) high = middle - 1;
        else if (code > b.readUInt32BE(group + 4)) low = middle + 1;
        else return b.readUInt32BE(group + 8) + code - b.readUInt32BE(group);
    }
    return 0;
}

function glyphInSegments(b, at, code) {
    if (code > 0xffff) return 0;
    const bytes = b.readUInt16BE(at + 6);
    for (let i = 0; i < bytes; i += 2) {
        const end = at + 14 + i;
        if (code > b.readUInt16BE(end)) continue;
        const start = b.readUInt16BE(end + bytes + 2);
        if (code < start) return 0;
        const delta = b.readUInt16BE(end + bytes * 2 + 2);
        const rangeAt = end + bytes * 3 + 2;
        const range = b.readUInt16BE(rangeAt);
        if (!range) return (code + delta) & 0xffff;
        const glyph = b.readUInt16BE(rangeAt + range + (code - start) * 2);
        return glyph ? (glyph + delta) & 0xffff : 0;
    }
    return 0;
}

/** Opens one font once and keeps it. */
function font(key) {
    if (loaded.has(key)) return loaded.get(key);
    const entry = FILES[key];
    const bytes = fs.readFileSync(path.join(FOLDER, entry.file));
    const tables = readTables(bytes);
    const unitsPerEm = bytes.readUInt16BE(tables.head + 18);
    const longWidths = bytes.readUInt16BE(tables.hhea + 34);
    const table = characterTable(bytes, tables.cmap);
    const known = new Map();
    const glyph = (code) => {
        if (known.size >= MAX_KNOWN && !known.has(code)) known.clear();
        if (!known.has(code)) known.set(code, table.format === 12 ? glyphInGroups(bytes, table.at, code) : glyphInSegments(bytes, table.at, code));
        return known.get(code);
    };
    const opened = {
        ...entry,
        key,
        bytes,
        covers: (code) => glyph(code) !== 0,
        width: (code) => bytes.readUInt16BE(tables.hmtx + Math.min(glyph(code), longWidths - 1) * 4) / unitsPerEm,
    };
    loaded.set(key, opened);
    return opened;
}

module.exports = { font, FILES, OTHER_ALPHABETS, FOLDER };
