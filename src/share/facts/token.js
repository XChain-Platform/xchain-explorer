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
 * XChain Explorer - the facts of a token's card
 *
 * Reads what the card says and where its pictures are; loadPicture() fetches one.
 * Words and picture share one budget of four database reads.
 *
 * The picture comes, in this order, from the FILE or the document the
 * description names, from the description itself, and from a FILE linked to the
 * token.
 *
 ********************************************************************/

'use strict';

const crypto = require('crypto');
const { tokenCardQuery } = require('../../db/share_sql.js');
const { CardBudget } = require('../budget.js');
const { coinOf } = require('../coins.js');
const { fileBytes, plainFileBytes } = require('../file_bytes.js');
const { pictureType } = require('../picture_type.js');
const { plainLine, groupedAmount } = require('../text.js');
const tis = require('../tis.js');

const MAX_NAME = 250;
const MAX_DESCRIPTION = 300;
const MAX_TAG_WORDS = 200;
const MAX_TAG_DESCRIPTION = 260;
const MAX_PICTURES = 3;
// A description file can change at its address, a picture hardly ever does.
const DOCUMENT_FRESH_MS = 10 * 60 * 1000;
const PICTURE_FRESH_MS = 24 * 60 * 60 * 1000;

const sha256 = (bytes) => crypto.createHash('sha256').update(bytes).digest('hex');

async function readRow(host, budget, coin, query){
    if(!budget.spend(1)) return null;
    const args = [coin.base.toLowerCase(), query.byNumber ? Number(query.byNumber) : query.tick];
    const rows = await host.db.doQuery({ coin: coin.code, data: {} }, tokenCardQuery(Boolean(query.byNumber)), args);
    const row = rows && rows[0];
    // The name is matched byte for byte, as the page's address is.
    return row && (query.byNumber || row.tick === query.tick) ? row : null;
}

// The description file: { bytes, waiting }, waiting while its server has not answered.
async function documentBytes(host, tools, coin, row, target){
    if(target.url){
        const { bytes, waiting } = await tools.outside.get(target.url, { until: tools.until, freshMs: DOCUMENT_FRESH_MS });
        const wrong = bytes && target.expectedHash && sha256(bytes) !== target.expectedHash;
        return { bytes: wrong ? null : bytes, waiting };
    }
    const { coin: fileCoin, index } = target.action;
    if(fileCoin === coin.code && row.doc_hash && Number(row.doc_index) === index){
        if(Number(row.doc_gated) === 1) return { bytes: null, waiting: false };
        const bytes = await plainFileBytes(host.db, tools.budget, fileCoin,
            { hash: row.doc_hash, ordinal: row.doc_ordinal, count: row.doc_count });
        // A FILE in several parts keeps no bytes in its own transaction.
        if(bytes) return { bytes, waiting: false };
    }
    return { bytes: await fileBytes(host.db, tools.budget, fileCoin, index), waiting: false };
}

function parsed(bytes){
    if(bytes.length > tis.MAX_METADATA_BYTES) return null;
    try { return JSON.parse(bytes.toString('utf8')); } catch(_){ return null; }
}

// An inscription answers with its picture written into the document.
function inscribedPicture(doc){
    const data = doc && Array.isArray(doc.images) && doc.images[0] && doc.images[0].data;
    const match = typeof data === 'string' ? /^data:image\/[a-z+.-]+;base64,([A-Za-z0-9+/=\s]+)$/i.exec(data) : null;
    return match ? [{ bytes: Buffer.from(match[1], 'base64') }] : [];
}

// What the document behind the description says, or nothing when it cannot be had.
async function readTarget(host, tools, coin, row, target){
    const nothing = { description: null, pictures: [], waiting: false };
    try {
        const { bytes, waiting } = await documentBytes(host, tools, coin, row, target);
        if(!bytes) return { ...nothing, waiting };
        if(pictureType(bytes)) return { ...nothing, pictures: [target.url ? { url: target.url } : { bytes }] };
        const doc = parsed(bytes);
        const read = tis.readDocument(doc, coin.code) || nothing;
        const inscribed = target.inscription ? inscribedPicture(doc) : [];
        return { description: read.description, pictures: [...inscribed, ...read.pictures], waiting: false };
    } catch(_){
        return nothing;
    }
}

async function publishedWith(host, tools, coin, row){
    const description = row.description;
    const target = tis.documentTarget(description, coin.code);
    const read = target ? await readTarget(host, tools, coin, row, target) : { description: null, pictures: [], waiting: false };
    const direct = target ? null : tis.directPicture(description);
    const pictures = direct ? [direct] : read.pictures;
    if(row.linked_picture != null)
        pictures.push({ action: { coin: coin.code, index: Number(row.linked_picture) } });
    const own = description != null && !tis.isLinkedDescription(description) ? String(description) : null;
    return { words: read.description || own, pictures: pictures.slice(0, MAX_PICTURES).map(named), waiting: read.waiting };
}

// Gives a picture a name without its bytes, for the hash in the card's address.
function named(picture){
    if(picture.action) return { ...picture, ref: `file:${picture.action.coin}:${picture.action.index}` };
    if(picture.url) return { ...picture, ref: `url:${picture.url}` };
    return { ...picture, ref: 'sha256:' + sha256(picture.bytes) };
}

/**
 * Load one of a token's pictures.
 *
 * @param {object} host the explorer
 * @param {{action?, url?, bytes?}} picture an entry of the card's list
 * @param {{outside: Outside, budget: CardBudget, until: number}} tools until: when waiting ends
 * @returns {Promise<{bytes: Buffer|null, type: string|null, waiting: boolean}>} no bytes for
 *          what is missing, locked or not a picture of a known type
 */
async function loadPicture(host, picture, { outside, budget = new CardBudget(), until }){
    let bytes = picture.bytes || null;
    let waiting = false;
    if(picture.url) ({ bytes, waiting } = await outside.get(picture.url, { until, freshMs: PICTURE_FRESH_MS }));
    else if(picture.action) bytes = await fileBytes(host.db, budget, picture.action.coin, picture.action.index);
    const type = bytes ? pictureType(bytes) : null;
    return { bytes: type ? bytes : null, type, waiting };
}

function factsOf(row, util){
    const amount = (value) => value == null ? null : groupedAmount(util.plainDecimal(value));
    const supply = { label: 'Supply', value: amount(row.supply) ?? '0' };
    const max = amount(row.max_supply);
    const lock = Number(row.lock_max_supply) === 1;
    return max && max !== '0' ? [supply, { label: 'Max supply', value: max, lock }] : [{ ...supply, lock }];
}

function tagsOf(name, words, facts, coin){
    const [supply, max] = facts;
    const lock = facts.at(-1).lock ? 'locked' : 'unlocked';
    const numbers = max ? `Supply ${supply.value}. Max supply ${max.value}, ${lock}.` : `Supply ${supply.value}, ${lock}.`;
    // The words make room, so the numbers are never cut.
    const room = Math.min(MAX_TAG_WORDS, MAX_TAG_DESCRIPTION - ' · '.length - numbers.length);
    return {
        title: `${name} on ${coin.label}`,
        description: words ? `${plainLine(words, room)} · ${numbers}` : `A token on ${coin.label}. ${numbers}`,
        alt: `${name}, a token on ${coin.label}. ${numbers}`
    };
}

async function readCard(host, code, query, { outside, until = 0 }){
    const coin = coinOf(code);
    if(!coin) return null;
    const budget = new CardBudget();
    const row = await readRow(host, budget, coin, query);
    if(!row || row.tick_id == null) return null;
    const { words, pictures, waiting } = await publishedWith(host, { outside, budget, until }, coin, row);
    const name = plainLine(row.tick, MAX_NAME);
    const facts = factsOf(row, host.db.util);
    const description = words ? plainLine(words, MAX_DESCRIPTION) || null : null;
    return {
        kind: 'token', number: String(row.tick_id), coin: coin.code, network: coin.network, chainName: coin.chainName,
        title: name, description, facts, status: null, picture: null, pictureType: null,
        tags: tagsOf(name, description, facts, coin),
        pictureTick: row.tick, pictures, waiting, budget
    };
}

/**
 * The card of one token by its name.
 *
 * @param {object} host the explorer instance
 * @param {string} coin coin code (BTC, TLTC, ...)
 * @param {string} id the token's name
 * @param {{outside: Outside, until: number}} tools until: when waiting for the description file ends
 * @returns {Promise<object|null>} null when the chain has no such token
 */
async function read(host, coin, id, tools){
    return typeof id === 'string' && id ? readCard(host, coin, { tick: id }, tools) : null;
}

/**
 * The same card by the number in a card's address.
 */
async function readByNumber(host, coin, number, tools){
    return readCard(host, coin, { byNumber: number }, tools);
}

module.exports = { read, readByNumber, loadPicture };
