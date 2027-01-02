// Copyright © 2025-2027 Dankest, LLC
// Based on XChain Platform by Dankest, LLC - https://dankest.llc
//
// SPDX-License-Identifier: AGPL-3.0-or-later
//
// This file is part of XChain Platform. Licensed under the GNU Affero
// General Public License v3.0 or later; see LICENSE.md. A commercial
// license (without AGPL source-disclosure terms) is available -
// contact legal@dankest.llc.

// Which entries of a token's info file are icons, and which one is the token's icon. The
// same rule as in the icon worker (src/icons/resolver.js): of the entries of type "icon" the
// one of 256x256, else the smallest larger one, else the largest smaller one, else one without
// a size; then an entry named just "icon"; then one of no known type whose name or role ends
// a word in "icon", such as "duck_icon.jpg"; then those of all three whose size says that they
// are not square; then the large picture.

import { textValue } from './tisFields.js';

const PICTURE_TYPES = ['standard', 'large', 'hires'];
const ICON_NAME = /^icon(?:[\s_-]*\d+(?:\s*[x×]\s*\d+)?(?:\s*px)?)?$/i;
const SAYS_ICON = /icon(?![a-z])/i;
const SIDE = 256;
// A picture counts as square up to this much longer than wide, or wider than high.
const SQUARE = 1.25;
const SMALLER = 1e6;
const UNKNOWN_SIZE = 2e6;
const NOT_SQUARE = 3e6;
const ONE_SIZE = /^(\d{1,5})(?:x(\d{1,5}))?$/;

const typeOf = (image) => (textValue(image.type) ?? '').toLowerCase();

/** An entry of type "icon", or one of no known type named just "icon", with or without a size. */
export function isIconEntry(image) {
    const type = typeOf(image);
    if (type === 'icon') return true;
    if (PICTURE_TYPES.includes(type)) return false;
    return [image.name, image.title, image.role].some((text) => ICON_NAME.test((textValue(text, true) ?? '').trim()));
}

function saysIcon(image) {
    return ![...PICTURE_TYPES, 'icon'].includes(typeOf(image))
        && [image.name, image.role].some((text) => SAYS_ICON.test(textValue(text) ?? ''));
}

function sizeRank([, one, other = one]) {
    const [short, long] = [Number(one), Number(other)].sort((a, b) => a - b);
    if (!long) return UNKNOWN_SIZE;
    if (short === SIDE && long === SIDE) return 0;
    return (long > short * SQUARE ? NOT_SQUARE : 0) + (long >= SIDE ? long - SIDE + 1 : SMALLER - long);
}

// Several sizes, such as "16x16 256x256", count with the best of them.
function rank(size) {
    const text = (textValue(size, true) ?? '').slice(0, 200).toLowerCase();
    const sizes = text.replace(/px/g, ' ').replace(/\s*[x×]\s*/g, 'x').split(/[\s,;]+/).map((one) => ONE_SIZE.exec(one)).filter(Boolean);
    return sizes.length ? Math.min(...sizes.map(sizeRank)) : UNKNOWN_SIZE;
}

export function iconEntry(entries) {
    const images = entries.filter(({ data }) => textValue(data)?.trim());
    const byName = (image) => Number(typeOf(image) !== 'icon');
    const icons = [
        ...images.filter(isIconEntry).sort((a, b) => byName(a) - byName(b) || rank(a.size) - rank(b.size)),
        ...images.filter(saysIcon),
    ];
    return icons.find((image) => rank(image.size) < NOT_SQUARE)
        ?? icons[0]
        ?? images.find((image) => typeOf(image) === 'large')
        ?? images.find((image) => typeOf(image) === 'standard')
        ?? images.find((image) => typeOf(image) === 'hires')
        ?? images[0];
}
