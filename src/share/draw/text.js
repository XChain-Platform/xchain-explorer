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
 * XChain Explorer - link card pictures: text
 *
 * Cleans what strangers wrote, decides which font draws which character, and
 * breaks or shortens lines so that nothing runs over the edge.
 *
 ********************************************************************/

'use strict';

const { shapedWidth } = require('./engine');
const { font, OTHER_ALPHABETS } = require('./fonts');

const MAX_LENGTH = 600;
const DOTS = '…';
// The drawing library stops on endless chains of joined letters; the longest real one is an emoji family.
const LONGEST_CHARACTER = 32;
const EMOJI = /\p{Emoji_Presentation}|\p{Regional_Indicator}|\uFE0F/u;
// Joiners and style marks steer the shaping and have no glyph of their own.
const SILENT = /[\u200C\u200D\uFE00-\uFE0F]/u;
// Direction marks could turn a name around, hidden characters could hide a second name in it.
const HIDDEN = /[\p{Cc}\p{Cs}\p{Co}\p{Cn}\u00AD\u034F\u061C\u115F\u1160\u17B4\u17B5\u180B-\u180F\u200B\u200E\u200F\u202A-\u202E\u2060-\u206F\u3164\uFEFF\uFFA0\uFFF0-\uFFFD\u{1BCA0}-\u{1BCA3}\u{1D173}-\u{1D17A}\u{E0000}-\u{E0FFF}]/gu;
const SKIN_TONES = /[\u{1F3FB}-\u{1F3FF}]/gu;
const WIDE_SCRIPT = /[\p{Script=Han}\p{Script=Hiragana}\p{Script=Katakana}\p{Script=Hangul}\u3000-\u303F\uFF00-\uFF60]/u;

const RIGHT_TO_LEFT = new Set(['hebrew', 'arabic']);

const graphemes = new Intl.Segmenter('en', { granularity: 'grapheme' });

/** Makes one plain line of whatever a stranger wrote. */
function clean(value, maxLength = MAX_LENGTH) {
    if (value === null || value === undefined) return '';
    return String(value).slice(0, maxLength * 4)
        .replace(/\uFEFF/g, '')
        .replace(/[\s\u2028\u2029]+/gu, ' ')
        .normalize('NFC')
        .replace(HIDDEN, '')
        .replace(SKIN_TONES, '')
        .replace(/(\p{M}{2})\p{M}+/gu, '$1')
        .replace(/ {2,}/g, ' ')
        .trim()
        .slice(0, maxLength)
        .replace(HIDDEN, '')
        .trim();
}

function escapeXml(value) {
    return String(value).replace(/[&<>"']/g, (c) => `&#${c.charCodeAt(0)};`);
}

function fontFor(grapheme, main) {
    if (grapheme.length > LONGEST_CHARACTER) return null;
    const codes = [...grapheme].filter((c) => !SILENT.test(c)).map((c) => c.codePointAt(0));
    if (!codes.length) return null;
    const order = EMOJI.test(grapheme) ? ['emoji', main, ...OTHER_ALPHABETS] : [main, ...OTHER_ALPHABETS];
    return order.find((key) => codes.every((code) => font(key).covers(code))) || null;
}

/**
 * Splits a text into characters with their font and width. What no font can
 * draw becomes dots, never an empty box.
 */
function measure(text, style) {
    const parts = [];
    for (const { segment } of graphemes.segment(text)) {
        const last = parts[parts.length - 1];
        let shown = segment;
        // Spaces, digits and signs stay with the script before them, so a sentence keeps its order.
        const follows = last && !last.missing && last.font !== 'emoji' && (segment === ' ' || (RIGHT_TO_LEFT.has(last.font) && !/\p{L}/u.test(segment)));
        let key = follows && [...segment].every((c) => font(last.font).covers(c.codePointAt(0))) ? last.font : fontFor(segment, style.font);
        if (!key) {
            const plain = segment.replace(/\p{M}+/gu, '');
            key = plain && plain !== segment ? fontFor(plain, style.font) : null;
            shown = plain;
        }
        if (!key) {
            if (last && last.missing) continue;
            shown = DOTS;
            key = style.font;
            parts.push({ text: shown, font: key, width: widthOf(shown, key, style), missing: true });
            continue;
        }
        parts.push({ text: shown, font: key, width: widthOf(shown, key, style) });
    }
    return parts;
}

// Tight letters are for the explorer's own font; letters that join must not be moved.
const spacingOf = (key, style) => (key === style.font && style.spacing ? style.spacing : 0);

function widthOf(grapheme, key, style) {
    let em = 0;
    for (const c of grapheme) if (!SILENT.test(c)) em += font(key).width(c.codePointAt(0));
    return (em + spacingOf(key, style) + (grapheme === ' ' ? style.words || 0 : 0)) * style.size;
}

const total = (parts) => parts.reduce((sum, part) => sum + part.width, 0);

function trimmed(parts) {
    let end = parts.length;
    while (end && parts[end - 1].text === ' ') end -= 1;
    let start = 0;
    while (start < end && parts[start].text === ' ') start += 1;
    return parts.slice(start, end);
}

function withDots(parts, style, maxWidth) {
    const dots = measure(DOTS, style);
    const room = maxWidth - total(dots);
    const kept = parts.slice();
    while (kept.length && (total(kept) > room || /[\s.,:;_\u3001\u3002-]/.test(kept[kept.length - 1].text))) kept.pop();
    return kept.length && kept[kept.length - 1].missing ? kept : [...kept, ...dots];
}

// A group stays on one line. Names may also break after a dot, a dash or a low line.
function groupsOf(parts, breakInNames) {
    const groups = [];
    let open = null;
    for (const part of parts) {
        const wide = WIDE_SCRIPT.test(part.text);
        if (!open || wide) { open = []; groups.push(open); }
        open.push(part);
        if (wide || part.text === ' ' || (breakInNames && /[._-]/.test(part.text))) open = null;
    }
    return groups;
}

/**
 * Breaks a text into lines.
 *
 * @param {string} text cleaned text
 * @param {{font: string, size: number, spacing?: number, words?: number}} style spacing between letters and words, in parts of the size
 * @param {{width: number, lines: number, names?: boolean, force?: boolean}} room
 *        force: split a word that is wider than a line, and shorten what does not fit
 * @returns {{lines: Array, whole: boolean}} whole is false when something did not fit
 */
function breakLines(text, style, room) {
    const lines = [[]];
    let whole = true;
    for (const group of groupsOf(measure(text, style), room.names)) {
        const line = lines[lines.length - 1];
        if (total(trimmed([...line, ...group])) <= room.width) { line.push(...group); continue; }
        if (total(trimmed(group)) <= room.width) { lines.push([...group]); continue; }
        if (!room.force) { whole = false; lines.push([...group]); continue; }
        for (const part of group) {
            const open = lines[lines.length - 1];
            if (open.length && total(open) + part.width > room.width) lines.push([part]);
            else open.push(part);
        }
    }
    const clear = lines.map(trimmed).filter((line) => line.length);
    if (clear.length <= room.lines) return { lines: clear, whole };
    const kept = clear.slice(0, room.lines);
    kept[room.lines - 1] = withDots(kept[room.lines - 1], style, room.width);
    return { lines: kept, whole: false };
}

/** One line, shortened with dots when it is too long. */
function oneLine(text, style, width) {
    const parts = trimmed(measure(text, style));
    return total(parts) <= width ? parts : withDots(parts, style, width);
}

/** True when at least one character can be drawn as itself. */
function canBeDrawn(text, main) {
    return measure(text, { font: main, size: 1 }).some((part) => !part.missing && part.text !== ' ');
}

// Spaces at the ends have no outline, so they are counted apart.
function runWidth(run, style) {
    const spacing = spacingOf(run.font, style) * style.size;
    const core = run.text.trim();
    const spaces = run.text.length - core.length;
    const shaped = core ? shapedWidth(run.font, escapeXml(core)) * style.size : 0;
    const words = (style.words || 0) * style.size;
    const inside = core.split(' ').length - 1;
    return shaped + [...core].length * spacing + inside * words + spaces * (font(run.font).width(32) * style.size + spacing + words);
}

/**
 * Writes one line as SVG. Each run of one font is a text of its own: the library
 * drops a whole line when scripts that join their letters share one text. A line
 * that turns out wider than its room after shaping gets slightly smaller letters.
 */
function lineToSvg(parts, x, baseline, wanted, colour, used, room = Infinity) {
    const runs = [];
    for (const part of parts) {
        const last = runs[runs.length - 1];
        if (last && last.font === part.font) last.text += part.text;
        else runs.push({ font: part.font, text: part.text });
    }
    const reversed = runs.length > 0 && RIGHT_TO_LEFT.has(runs[0].font);
    if (reversed) runs.reverse();
    const wide = runs.reduce((sum, run) => sum + runWidth(run, wanted), 0);
    const shrink = Math.min(1, room / (wide || 1));
    const style = { ...wanted, size: wanted.size * shrink };
    const words = (style.words ? ` word-spacing="${(style.words * style.size).toFixed(3)}"` : '');
    let at = x;
    return runs.map((run) => {
        used.add(run.font);
        const { family, weight } = font(run.font);
        const before = run.text.length - (reversed ? run.text.trimEnd() : run.text.trimStart()).length;
        const shift = before * (font(run.font).width(32) + (style.words || 0)) * style.size;
        const tight = spacingOf(run.font, style);
        const spacing = (tight ? ` letter-spacing="${(tight * style.size).toFixed(3)}"` : '') + words;
        const svg = !run.text.trim() ? '' : `<text x="${(at + shift).toFixed(2)}" y="${baseline.toFixed(2)}" font-family="${family}" font-weight="${weight}" font-size="${style.size.toFixed(2)}" fill="${colour}"${spacing}>${escapeXml(run.text.trim())}</text>`;
        at += runWidth(run, style);
        return svg;
    }).join('');
}

module.exports = { clean, escapeXml, measure, breakLines, oneLine, canBeDrawn, lineToSvg, total };
