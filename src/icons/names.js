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
 * XChain Explorer - names in the icon folder
 *
 * {folder}/{BASE}/{network}/index.json              which token has which icon
 *   {folder}/{BASE}/{network}/{ab}/{key}-{mark}.png     256 by 256
 *   {folder}/{BASE}/{network}/{ab}/{key}-{mark}-64.png  64 by 64
 *
 * The key comes from the token's name and the mark from the picture. A name is
 * free text, so it never becomes a file name itself: slashes, dots, percent signs
 * and names that differ only in capital letters all stay apart on any file system.
 * A file never changes once it is written, because another picture has another mark.
 *
 ********************************************************************/

'use strict';

const crypto = require('crypto');

const BASES = ['BTC', 'LTC', 'DOGE'];
const NETWORKS = ['mainnet', 'testnet', 'regtest'];
const MARK = /^[0-9a-f]{12}$/;
const PICTURE_FILE = /^([0-9a-f]{40})-([0-9a-f]{12})(-64)?\.png$/;
const LARGE = 256;
const SMALL = 64;
const INDEX = 'index.json';

const sha256 = (value) => crypto.createHash('sha256').update(value).digest('hex');

// The place of one blockchain and network, or null for any other words.
function placeOf(base, network){
    return BASES.includes(base) && NETWORKS.includes(network) ? `${base}/${network}` : null;
}

const markOf = (bytes) => sha256(bytes).slice(0, 12);
const keyOf = (tick) => sha256(Buffer.from(String(tick), 'utf8')).slice(0, 40);

/** The file of an icon, relative to the icon folder. */
function pictureFile(place, tick, mark, side = LARGE){
    const key = keyOf(tick);
    return `${place}/${key.slice(0, 2)}/${key}-${mark}${side === SMALL ? '-64' : ''}.png`;
}

/**
 * The index as text: pairs of a token's name and its mark. An empty mark says the
 * token keeps the default logo on purpose.
 */
function indexText(pairs){
    return JSON.stringify({ v: 1, icons: [...pairs] });
}

// A token's name can be any word, "__proto__" too, so the pairs become a Map.
function readIndex(text){
    const doc = JSON.parse(text);
    if(!doc || doc.v !== 1 || !Array.isArray(doc.icons)) throw new Error('not an icon index');
    return new Map(doc.icons.filter(pair => Array.isArray(pair) && typeof pair[0] === 'string' &&
        (pair[1] === '' || MARK.test(pair[1]))).map(pair => [pair[0], pair[1]]));
}

module.exports = { placeOf, pictureFile, keyOf, markOf, indexText, readIndex, sha256, MARK, PICTURE_FILE, LARGE, SMALL, INDEX };
