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
 * XChain Explorer - strangers' text, made fit for a card
 *
 * Names, descriptions and memos are written by anyone. What leaves here is one
 * line of plain text of a limited length, with nothing in it that turns the
 * reading direction around or hides characters. Escaping for HTML is separate,
 * because it depends on the place the text stands in.
 *
 ********************************************************************/

'use strict';

// Direction marks and overrides, zero-width and invisible characters. The joiner
// U+200D stays: many emoji are built with it.
const INVISIBLE = /[\u061c\u180e\u200b\u200c\u200e\u200f\u2028-\u202e\u2060-\u206f\ufeff\ufff9-\ufffb]/g;
// Stacked accents beyond what any alphabet needs cover the lines around them.
const STACKED_MARKS = /(\p{M}{4})\p{M}+/gu;

/**
 * One line of plain text, cut at a whole character with an ellipsis.
 *
 * @param {*} value what a stranger wrote
 * @param {number} max the most characters that may come back
 * @returns {string} '' when nothing readable is left
 */
function plainLine(value, max){
    if(typeof value !== 'string' && typeof value !== 'number') return '';
    // Nothing far beyond the cut can show, so it is not worth the work.
    const text = String(value).slice(0, max * 8).toWellFormed()
        .replace(/[\s\u2028\u2029]+/g, ' ')
        .replace(/\p{Cc}/gu, '')
        .replace(INVISIBLE, '')
        .replace(STACKED_MARKS, '$1')
        .replace(/ {2,}/g, ' ')
        .trim();
    const points = Array.from(text);
    if(points.length <= max) return text;
    return points.slice(0, max - 1).join('').trimEnd() + '…';
}

const HTML_ESCAPES = { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' };

/**
 * Text for an HTML attribute in quotes or for the content of an element.
 */
function escapeHtml(value){
    return String(value).replace(/[&<>"']/g, (char) => HTML_ESCAPES[char]);
}

/**
 * A decimal amount in full, grouped by thousands, without trailing zeros.
 * Works on the digits, so no amount is ever rounded.
 *
 * @returns {string|null} null for anything that is not a plain decimal
 */
function groupedAmount(value){
    const match = /^(-?)0*(\d+)(?:\.(\d*?)0*)?$/.exec(String(value ?? '').trim());
    if(!match) return null;
    const whole = match[2].replace(/\B(?=(\d{3})+(?!\d))/g, ',');
    return match[1] + whole + (match[3] ? '.' + match[3] : '');
}

module.exports = { plainLine, escapeHtml, groupedAmount };
