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
 * XChain Explorer - the addresses of the link previews
 *
 * /share/<COIN>/<kind>/<id> answers a preview robot, and
 * /icon/card/<COIN>/<kind>-<number>-<hash>.jpg is the picture its answer names.
 * Both are read strictly: whatever does not fit is no preview, never an error.
 *
 ********************************************************************/

'use strict';

const crypto = require('crypto');
const { coinOf } = require('./coins.js');

const KINDS = Object.freeze(['token', 'address', 'action', 'tx']);
const CARD_FILE = new RegExp(`^(${KINDS.join('|')})-(0|[1-9][0-9]{0,19})-([0-9a-f]{12})\\.jpg$`);
const MAX_TICK = 250;
const MAX_PATH = 4096;
// Part of every hash. Raise it when the drawing changes, so that every card gets
// a new address and no cache keeps the old look.
const CARD_LOOK = 1;

const ID_SHAPES = {
    token:   (id) => id.length <= MAX_TICK && !/\p{Cc}/u.test(id) && id.isWellFormed() ? id : null,
    // The facts check the address itself; here only its alphabet counts.
    address: (id) => /^[A-Za-z0-9]{14,120}$/.test(id) ? id : null,
    action:  (id) => /^(?:0|[1-9][0-9]{0,14})$/.test(id) ? id : null,
    tx:      (id) => /^[0-9a-f]{64}$/i.test(id) ? id.toLowerCase() : null
};

/**
 * The page behind a path under /share, or null for anything else.
 *
 * @param {string} path the raw, still encoded path after /share
 * @returns {{coin: object, kind: string, id: string}|null}
 */
function parseSharePath(path){
    if(typeof path !== 'string' || path.length > MAX_PATH) return null;
    const match = /^\/([^/]+)\/([^/]+)\/([^/]+)\/?$/.exec(path);
    if(!match || !KINDS.includes(match[2])) return null;
    const coin = coinOf(match[1]);
    if(!coin) return null;
    let id;
    try { id = decodeURIComponent(match[3]); } catch(_){ return null; }
    id = ID_SHAPES[match[2]](id);
    return id ? { coin, kind: match[2], id } : null;
}

/**
 * The card behind a path under /icon/card, or null.
 */
function parseCardPath(path){
    const match = typeof path === 'string' ? /^\/([A-Z]{3,5})\/([a-z0-9.-]{1,80})$/.exec(path) : null;
    const coin = match && coinOf(match[1]);
    const file = coin && CARD_FILE.exec(match[2]);
    return file ? { coin, kind: file[1], number: file[2], hash: file[3] } : null;
}

// Everything that shows on the card. The picture counts by its reference, so the
// address can be checked without fetching the picture; no reference means that the
// card shows none, and the same card with its picture has an address of its own.
function cardHash(card, pictureRef){
    return crypto.createHash('sha256').update(JSON.stringify([
        CARD_LOOK, card.kind, card.number, card.coin, card.network, card.chainName, card.title, card.description,
        (card.facts || []).map(fact => [fact.label, fact.value, fact.lock ?? null]), card.status, pictureRef || null
    ])).digest('hex').slice(0, 12);
}

// The name of a card's file, which is also its key in every memory. Built only
// from a known coin, a known kind, digits and hex.
function cardName({ coin, kind, number, hash }){
    return `${coin}-${kind}-${number}-${hash}.jpg`;
}

const cardPath = ({ coin, kind, number, hash }) => `/icon/card/${coin}/${kind}-${number}-${hash}.jpg`;

const CARD_NAME = new RegExp(`^[A-Z]{3,5}-(?:${KINDS.join('|')})-[0-9]{1,20}-[0-9a-f]{12}\\.jpg$`);

// True for the requests the previews answer, which count in a bucket of their own.
function isShareRequest(req){
    return !!req && (req.method === 'GET' || req.method === 'HEAD') && /^\/share(?:\/|$)/.test(String(req.path || ''));
}

module.exports = { KINDS, CARD_NAME, parseSharePath, parseCardPath, cardHash, cardName, cardPath, isShareRequest };
