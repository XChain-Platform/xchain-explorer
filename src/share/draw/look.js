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
 * XChain Explorer - link card pictures: the look
 *
 * Everything that decides how a card looks is here: a poster. The picture
 * stands at the right over the whole height, its own colours fill the card.
 * All four kinds of card use the same frame.
 *
 ********************************************************************/

'use strict';

const { breakLines, canBeDrawn, clean, lineToSvg, measure, oneLine, total } = require('./text');

const WIDTH = 1200;
const HEIGHT = 630;
const PICTURE_BOX = { width: 560, height: HEIGHT };

const COLOUR = {
    ground: '#0B0F17',
    title: '#F3F6FB',
    text: '#DCE4EF',
    label: '#C3CDDB',
    good: '#4ADE80',
    wait: '#FCD34D',
    bad: '#FCA5A5',
    plate: '#E8EDF4',
};
const PAD = { left: 56, right: 44, top: 44, bottom: 44 };
const LOGO = { width: 142, height: 88 };
const CHAIN = { icon: 48, gap: 14, style: { font: 'semibold', size: 40 } };
const TITLE = { font: 'extrabold', spacing: -0.025, words: 0.06, max: 104, maxWide: 86, min: 44, lines: 3, line: 1.04 };
const TEXT = { font: 'medium', size: 42, line: 1.24, lines: 2 };
const LABEL = { font: 'medium', size: 36 };
const VALUE = { font: 'bold', size: 58, spacing: -0.02, words: 0.08 };
const LOCK = { font: 'bold', size: 38, icon: 36, gap: 10 };
const STATUS = { font: 'bold', size: 38 };
const GAP = { top: 36, middle: 20, facts: 56, air: 14 };
const FACTS_HEIGHT = (LABEL.size + VALUE.size) * 1.2;
const SMALLEST_FACTS = 0.8;

// Where the font puts its baseline inside a line of the given height.
const baselineIn = (size, lineHeight) => (lineHeight - 1.2102 * size) / 2 + 0.96875 * size;

const LOCK_BODY = '<rect x="3" y="11" width="18" height="11" rx="2"/>';
const LOCK_CLOSED = `${LOCK_BODY}<path d="M7 11V7a5 5 0 0 1 10 0v4"/>`;
const LOCK_OPEN = `${LOCK_BODY}<path d="M7 11V7a5 5 0 0 1 9.9-1"/>`;

const KIND_NAMES = { token: 'Token', address: 'Address', action: 'Action', tx: 'Transaction' };

function chainLabel(card) {
    const name = clean(card.chainName, 40) || clean(card.coin, 12);
    const network = clean(card.network, 20);
    if (!network || /^main/i.test(network) || name.toLowerCase().includes(network.toLowerCase())) return name;
    return `${name} ${network[0].toUpperCase()}${network.slice(1)}`;
}

function titleOf(card) {
    const title = clean(card.title, 200);
    if (title && canBeDrawn(title, TITLE.font)) return title;
    return `${KIND_NAMES[card.kind] || 'XChain'}${/^\d{1,15}$/.test(card.number) ? ` ${card.number}` : ''}`;
}

// The largest size at which the whole title fits, and only then the dots.
function layTitle(title, width, height, max) {
    for (let size = max; size >= TITLE.min; size -= 2) {
        const lines = Math.min(TITLE.lines, Math.floor(height / (size * TITLE.line)));
        const style = { ...TITLE, size };
        const laid = breakLines(title, style, { width, lines, names: true });
        if (lines >= 1 && laid.whole) return { style, lines: laid.lines };
    }
    const style = { ...TITLE, size: TITLE.min };
    const lines = Math.max(1, Math.min(TITLE.lines, Math.floor(height / (TITLE.min * TITLE.line))));
    return { style, lines: breakLines(title, style, { width, lines, names: true, force: true }).lines };
}

function layFacts(card, width) {
    let facts = (card.facts || []).slice(0, 4).map((fact) => ({
        label: clean(fact.label, 40), value: clean(fact.value, 60), lock: fact.lock,
    })).filter((fact) => fact.value);
    while (facts.length) {
        const parts = facts.map((fact) => {
            const value = measure(fact.value, VALUE);
            const label = measure(fact.label, LABEL);
            const lock = typeof fact.lock === 'boolean'
                ? 20 + LOCK.icon + LOCK.gap + total(measure(fact.lock ? 'Locked' : 'Unlocked', LOCK)) : 0;
            return { value, label, lock: fact.lock, width: Math.max(total(label), total(value) + lock) };
        });
        const needed = parts.reduce((sum, part) => sum + part.width, 0) + GAP.facts * (parts.length - 1);
        const scale = Math.min(1, width / needed);
        if (scale >= SMALLEST_FACTS) return { parts, scale };
        if (facts.length > 1) { facts = facts.slice(0, -1); continue; }
        const room = width / SMALLEST_FACTS - (parts[0].lock === undefined ? 0 : 260);
        const only = { label: oneLine(facts[0].label, LABEL, width / SMALLEST_FACTS), value: oneLine(facts[0].value, VALUE, room), lock: facts[0].lock, width: 0 };
        return { parts: [only], scale: SMALLEST_FACTS };
    }
    return { parts: [], scale: 1 };
}

function drawFacts({ parts, scale }, column, used) {
    let x = PAD.left;
    const top = HEIGHT - PAD.bottom - FACTS_HEIGHT * scale;
    const labelLine = top + baselineIn(LABEL.size, LABEL.size * 1.2) * scale;
    const valueLine = top + (LABEL.size * 1.2 + baselineIn(VALUE.size, VALUE.size * 1.2)) * scale;
    const scaled = (style) => ({ ...style, size: style.size * scale });
    return parts.map((part) => {
        let svg = lineToSvg(part.label, x, labelLine, scaled(LABEL), COLOUR.label, used, PAD.left + column - x)
            + lineToSvg(part.value, x, valueLine, scaled(VALUE), COLOUR.title, used, PAD.left + column - x);
        if (typeof part.lock === 'boolean') {
            const colour = part.lock ? COLOUR.good : COLOUR.wait;
            const at = x + (total(part.value) + 20) * scale;
            const size = LOCK.icon * scale;
            svg += `<g transform="translate(${at.toFixed(2)} ${(valueLine - size).toFixed(2)}) scale(${(size / 24).toFixed(4)})" fill="none" stroke="${colour}" stroke-width="2.6" stroke-linecap="round" stroke-linejoin="round">${part.lock ? LOCK_CLOSED : LOCK_OPEN}</g>`
                + lineToSvg(measure(part.lock ? 'Locked' : 'Unlocked', LOCK), at + size + LOCK.gap * scale, valueLine - 4.2 * scale, scaled(LOCK), colour, used);
        }
        x += (part.width + GAP.facts) * scale;
        return svg;
    }).join('');
}

function statusColour(status) {
    return /not valid|invalid|failed|refused/i.test(status) ? COLOUR.bad : COLOUR.wait;
}

function drawGround(picture) {
    if (!picture) {
        return {
            defs: `<radialGradient id="a" gradientUnits="userSpaceOnUse" cx="0" cy="0" r="1" gradientTransform="translate(1200 0) scale(760 620)"><stop offset="0" stop-color="#0089D0" stop-opacity=".55"/><stop offset=".75" stop-color="#0089D0" stop-opacity="0"/></radialGradient>
<radialGradient id="b" gradientUnits="userSpaceOnUse" cx="0" cy="0" r="1" gradientTransform="translate(984 693) scale(760 620)"><stop offset="0" stop-color="#8A288F" stop-opacity=".62"/><stop offset=".75" stop-color="#8A288F" stop-opacity="0"/></radialGradient>`,
            body: '<rect width="1200" height="630" fill="url(#b)"/><rect width="1200" height="630" fill="url(#a)"/>',
        };
    }
    return {
        defs: '<linearGradient id="s"><stop offset="0" stop-color="#080B12" stop-opacity=".66"/><stop offset=".6" stop-color="#080B12" stop-opacity=".56"/><stop offset="1" stop-color="#080B12" stop-opacity=".1"/></linearGradient>',
        body: `<image x="-80" y="-80" width="1360" height="790" preserveAspectRatio="none" href="${picture.glow}"/><rect width="1200" height="630" fill="url(#s)"/>`,
    };
}

function drawPicture(picture) {
    if (!picture) return '';
    const x = WIDTH - picture.width;
    const y = Math.round((HEIGHT - picture.height) / 2);
    const at = `x="${x}" y="${y}" width="${picture.width}" height="${picture.height}"`;
    const plate = picture.needsPlate ? `<rect ${at} fill="${COLOUR.plate}"/>` : '';
    return `${picture.shadow || ''}${plate}<image ${at} href="${picture.href}"/>`;
}

/**
 * Lays out one card.
 *
 * @param {object} card see draw_card.js
 * @param {null|{href: string, glow: string, width: number, height: number, needsPlate: boolean, shadow: string}} picture
 * @param {{logo: string, chain: string|null}} marks our own small pictures as data addresses
 * @returns {{svg: string, fonts: Set<string>}}
 */
function layOut(card, picture, marks) {
    const used = new Set();
    const column = WIDTH - (picture ? picture.width : 0) - PAD.left - PAD.right;
    const wide = picture && picture.width > picture.height;

    const facts = layFacts(card, column);
    const factsHeight = facts.parts.length ? FACTS_HEIGHT * facts.scale : 0;
    const from = PAD.top + LOGO.height;
    const to = HEIGHT - PAD.bottom - factsHeight;
    const room = to - from - GAP.air * 2;

    const status = clean(card.status, 60);
    const statusHeight = status ? STATUS.size * 1.2 + GAP.middle : 0;
    const description = clean(card.description);
    const showText = description && canBeDrawn(description, TEXT.font);
    const text = showText ? breakLines(description, TEXT, { width: column, lines: TEXT.lines, force: true }).lines : [];
    const textHeight = text.length ? text.length * TEXT.size * TEXT.line + GAP.middle : 0;
    const title = layTitle(titleOf(card), column, room - statusHeight - textHeight, wide ? TITLE.maxWide : TITLE.max);
    const titleHeight = title.lines.length * title.style.size * TITLE.line;

    let y = from + GAP.air + Math.max(0, (room - titleHeight - statusHeight - textHeight) / 2);
    let middle = '';
    for (const line of title.lines) {
        const height = title.style.size * TITLE.line;
        middle += lineToSvg(line, PAD.left, y + baselineIn(title.style.size, height), title.style, COLOUR.title, used, column);
        y += height;
    }
    if (status) {
        y += GAP.middle;
        middle += lineToSvg(oneLine(status, STATUS, column), PAD.left, y + baselineIn(STATUS.size, STATUS.size * 1.2), STATUS, statusColour(status), used, column);
        y += STATUS.size * 1.2;
    }
    if (text.length) y += GAP.middle;
    for (const line of text) {
        middle += lineToSvg(line, PAD.left, y + baselineIn(TEXT.size, TEXT.size * TEXT.line), TEXT, COLOUR.text, used, column);
        y += TEXT.size * TEXT.line;
    }

    const chainX = PAD.left + LOGO.width + GAP.top;
    const chainMiddle = PAD.top + LOGO.height / 2;
    const chainText = chainX + (marks.chain ? CHAIN.icon + CHAIN.gap : 0);
    const chain = oneLine(chainLabel(card), CHAIN.style, PAD.left + column - chainText);
    const top = `<image x="${PAD.left}" y="${PAD.top}" width="${LOGO.width}" height="${LOGO.height}" href="${marks.logo}"/>`
        + (marks.chain ? `<image x="${chainX}" y="${chainMiddle - CHAIN.icon / 2}" width="${CHAIN.icon}" height="${CHAIN.icon}" href="${marks.chain}"/>` : '')
        + lineToSvg(chain, chainText, chainMiddle - 24 + baselineIn(40, 48), CHAIN.style, COLOUR.title, used, PAD.left + column - chainText);

    const ground = drawGround(picture);
    const svg = `<svg xmlns="http://www.w3.org/2000/svg" width="${WIDTH}" height="${HEIGHT}" viewBox="0 0 ${WIDTH} ${HEIGHT}">
<defs>${ground.defs}<clipPath id="c"><rect x="0" y="0" width="${PAD.left + column + 8}" height="${HEIGHT}"/></clipPath></defs>
<rect width="${WIDTH}" height="${HEIGHT}" fill="${COLOUR.ground}"/>${ground.body}${drawPicture(picture)}
<g clip-path="url(#c)">${top}${middle}${drawFacts(facts, column, used)}</g></svg>`;
    return { svg, fonts: used };
}

module.exports = { layOut, chainLabel, WIDTH, HEIGHT, PICTURE_BOX, LOGO, CHAIN, GROUND: [11, 15, 23] };
