// Copyright © 2025-2026 Dankest, LLC
// SPDX-License-Identifier: AGPL-3.0-or-later

import { TWO_WAY, textBlocks } from './fileContent.js';

// Lines, the pieces around hidden characters and direction changes count as elements. Each level
// adds four spaces to its lines. One value takes the cube of its direction changes to lay out.
export const JSON_LIMIT = Object.freeze({ elements: 10000, depth: 100, turns: 200 });

// Characters that show nothing, look like a space or change the writing direction.
const HIDDEN = '[\\p{Default_Ignorable_Code_Point}\\p{Cf}\\p{Zl}\\p{Zp}\\u00a0\\u1680\\u2000-\\u200a\\u202f\\u205f\\u2800\\u3000]';
// The joiners inside one emoji draw that emoji, so they come first and stay as they are.
const EMOJI = '[0-9#*]\\ufe0f\\u20e3|\\p{Extended_Pictographic}(?:\\ufe0f|\\p{Emoji_Modifier})?(?:\\u200d(?=\\p{Extended_Pictographic}))?';
const ANY_HIDDEN = new RegExp(HIDDEN, 'u');
const SPLIT = new RegExp(`${EMOJI}|(${HIDDEN})`, 'gu');

// Cuts a text into plain strings and { code, text } marks, one per hidden character.
export function markedPieces(text) {
    if (!ANY_HIDDEN.test(text)) return [text];
    const pieces = [];
    let from = 0;
    for (const match of text.matchAll(SPLIT)) {
        if (match[1] === undefined) continue;
        if (match.index > from) pieces.push(text.slice(from, match.index));
        pieces.push({ code: `U+${match[1].codePointAt(0).toString(16).toUpperCase().padStart(4, '0')}`, text: match[1] });
        from = match.index + match[1].length;
    }
    if (from < text.length) pieces.push(text.slice(from));
    return pieces;
}

const NUMBER = /[\p{N}\u066b\u066c]/u;
// Signs that take the direction of the text around them. Brackets do not always.
const NEUTRAL = /[\s!"#$%&'*+,\-./:;=?@\\^_`|~\u2010-\u2027]/;

// How often a text changes its writing direction, counted high where it is not certain.
export function directionTurns(text) {
    if (!TWO_WAY.test(text)) return 0;
    let turns = 0;
    let right = false;
    let number = false;
    for (const character of text) {
        const twoWay = TWO_WAY.test(character);
        if (NUMBER.test(character)) {
            // Each number within right-to-left text turns the direction there and back.
            if ((right || twoWay) && !number) turns += 2;
            number = right || twoWay;
            continue;
        }
        number = false;
        if (!twoWay && NEUTRAL.test(character)) continue;
        if (twoWay !== right) turns += 1;
        right = twoWay;
    }
    return turns;
}

function stringEnd(text, start) {
    let index = start + 1;
    while (index < text.length && text[index] !== '"') index += text[index] === '\\' ? 2 : 1;
    return index + 1;
}

// The parts of a valid JSON text, each exactly as written.
export function* jsonTokens(text) {
    const other = /[^\s{}[\]:,"]+/y;
    let index = 0;
    while (index < text.length) {
        const first = text[index];
        let end = index + 1;
        if (first === '"') {
            end = stringEnd(text, index);
        } else if (!/[\s{}[\]:,]/.test(first)) {
            other.lastIndex = index;
            end = index + other.exec(text)[0].length;
        }
        if (!/\s/.test(first)) yield text.slice(index, end);
        index = end;
    }
}

function isJson(text) {
    if (!/^[ \t\r\n]*[{[]/.test(text)) return false;
    try {
        JSON.parse(text);
        return true;
    } catch { return false; }
}

// The lines of a JSON text, or null for any other text and for one too large to lay out.
// JSON.parse only judges the text: what it returns loses long numbers, escapes and doubled names.
export function jsonLines(text, limit = JSON_LIMIT) {
    if (!isJson(text)) return null;
    let line = { depth: 0, parts: [] };
    const lines = [line];
    let elements = 1;
    let opened = false;
    const nextLine = (depth) => {
        line = { depth, parts: [] };
        lines.push(line);
        elements += 1;
    };
    for (const token of jsonTokens(text)) {
        const closing = token === '}' || token === ']';
        if (opened && !closing) nextLine(line.depth + 1);
        if (closing && !opened) nextLine(line.depth - 1);
        opened = token === '{' || token === '[';
        if (token === ':') {
            line.parts.at(-1).kind = 'name';
            line.parts.push({ kind: null, pieces: [': '] });
        } else if (opened || closing || token === ',') {
            line.parts.push({ kind: null, pieces: [token] });
            if (token === ',') nextLine(line.depth);
        } else if (token[0] === '"') {
            // Mixed directions freeze browsers, and a value cannot be cut into blocks like plain text.
            if (textBlocks(token).length > 1) return null;
            const turns = directionTurns(token);
            if (turns > limit.turns) return null;
            const pieces = markedPieces(token);
            elements += pieces.length - 1 + turns;
            line.parts.push({ kind: 'string', pieces });
        } else {
            line.parts.push({ kind: /^[tfn]/.test(token) ? 'word' : 'number', pieces: [token] });
        }
        if (elements > limit.elements || line.depth > limit.depth) return null;
    }
    return lines;
}
