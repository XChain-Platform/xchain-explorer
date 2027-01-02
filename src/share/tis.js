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
 * XChain Explorer - which picture and which words a token publishes
 *
 * The server's copy of the token page's own rules (web/src/tis/ and
 * web/src/pages/token/stagePick.js), so the card shows the picture the page
 * shows. The page's modules are browser modules and are not loaded here; a
 * parity test runs both over the same documents and holds them together.
 *
 * Nothing in this file fetches anything.
 *
 ********************************************************************/

'use strict';

const { tokenInfo_metadataUrl, tokenInfo_expectedHash, tokenInfo_jsonPattern } = require('../content/js/xchain/token_info.js');
const { resolveDescriptionToSource, isIconEntry } = require('../icons/resolver.js');

const MAX_METADATA_BYTES = 2 * 1024 * 1024;
const MAX_MEDIA = 256;
const MAX_LEGACY_DESCRIPTION_CHARS = 128 * 1024;
// Only the first lines fit on a card, so only they are turned into plain text.
const DESCRIPTION_START = 8 * 1024;

const ACTION_REF = /^action:(?:(BTC|LTC|DOGE):)?([0-9]{1,15})$/i;
const RAW_FILE_PATH = /^\/([TR]?(?:BTC|LTC|DOGE))\/api\/file\/([0-9]{1,15})\/raw$/;
const LEGACY_KEYS = new Set([
    'asset', 'token', 'icon', 'image', 'image_large', 'image_large_hd', 'image_title', 'pgpsig',
    'category', 'subcategory', 'category_custom', 'website_alternate1', 'website_alternate2'
]);
const DESCRIPTION_IMAGE_TYPES = ['gif', 'jpg', 'jpeg', 'png'];
const BREAK_TAG = /<(?:\/?br|\/(?:p|div|li|h[1-6]))(?:[\s/](?:"[^"<]*"|'[^'<]*'|[^<>"'])*)?>/gi;
const NAMED_ENTITIES = {
    amp: '&', lt: '<', gt: '>', quot: '"', apos: "'", nbsp: ' ', hellip: '…', ndash: '–', mdash: '\u2014',
    lsquo: '‘', rsquo: '’', ldquo: '“', rdquo: '”', bull: '•', middot: '·', copy: '©', reg: '®', trade: '™'
};

// The FILE behind "action:<index>" or "action:<COIN>:<index>", on the page's network.
function actionTarget(ref, pageCoin){
    const match = typeof ref === 'string' ? ACTION_REF.exec(ref.trim()) : null;
    if(!match) return null;
    const page = /^([TR]?)(BTC|LTC|DOGE)$/.exec(pageCoin);
    if(!page) return null;
    return { coin: page[1] + (match[1] ? match[1].toUpperCase() : page[2]), index: Number(match[2]) };
}

function httpsUrl(value){
    if(typeof value !== 'string' || !/^https:\/\//i.test(value.trim())) return null;
    try {
        const url = new URL(value.trim());
        return url.protocol === 'https:' && !url.username && !url.password ? url.href : null;
    } catch(_){
        return null;
    }
}

// Where one picture entry leads: a FILE on the chain, an https address, or nowhere.
function pictureTarget(entry, pageCoin){
    const action = actionTarget(entry.data_ref, pageCoin);
    if(action) return { action };
    const path = typeof entry.data === 'string' ? RAW_FILE_PATH.exec(entry.data.trim()) : null;
    if(path) return { action: { coin: path[1], index: Number(path[2]) } };
    const url = httpsUrl(entry.data);
    return url ? { url } : null;
}

const textValue = (value) => typeof value === 'string' ? value
    : typeof value === 'number' && Number.isFinite(value) ? String(value) : undefined;
const entries = (value) => Array.isArray(value)
    ? value.slice(0, MAX_MEDIA).filter(entry => entry && typeof entry === 'object' && !Array.isArray(entry)) : [];

function isLegacyDocument(doc){
    return typeof doc.audio === 'string' || typeof doc.video === 'string' ||
        Object.keys(doc).some(key => LEGACY_KEYS.has(key) || /^(contact_|website_social_)/.test(key));
}

function gatewayUrl(value){
    if(typeof value !== 'string') return value;
    return value.replace(/^ipfs:\/\//i, 'https://ipfsc.crystalsuite.com/').replace(/^ar:/i, 'https://arweave.net/');
}

// The pictures a document in the old format names, in the order the page lists them.
function legacyImages(doc){
    const text = (key) => textValue(doc[key]);
    const main = gatewayUrl((typeof doc.icon === 'string' && doc.icon) || (typeof doc.image === 'string' ? doc.image : undefined));
    const images = entries(doc.images).map(entry => ({ ...entry }));
    if(main && !images.some(entry => entry.data == main)) images.push({ type: 'icon', data: main });
    if(text('image_large')) images.push({ type: 'large', name: text('image_title'), data: text('image_large') });
    if(text('image_large_hd')) images.push({ type: 'hires', name: text('image_title'), data: text('image_large_hd') });
    for(const entry of images) entry.data = gatewayUrl(entry.data);
    const seen = new Set(images.map(entry => entry.data));
    for(const [word] of (text('description') || '').matchAll(/(((https?:\/\/)|(www\.))[^\s]+)/g)){
        const url = word.split('?')[0].replace(/"/g, '');
        if(!DESCRIPTION_IMAGE_TYPES.includes(url.split('.').pop().toLowerCase())) continue;
        if(seen.has(url) || images.length >= MAX_MEDIA) continue;
        images.push({ type: 'hires', data: url });
        seen.add(url);
    }
    return images.slice(0, MAX_MEDIA);
}

// The stage's order: the first picture that does not speak of an icon, then the others, and
// the icons of the token only after every real picture.
function stageOrder(images){
    const open = images.filter(entry => !entry.locked);
    const icons = open.filter(isIconEntry);
    const real = open.filter(entry => !isIconEntry(entry));
    return real.length ? [...firstShown(real), ...icons] : firstShown(open);
}

function firstShown(images){
    const first = images.findIndex(entry => !/icon/i.test(`${textValue(entry.name) ?? ''} ${textValue(entry.title) ?? ''}`));
    return first > 0 ? [images[first], ...images.slice(0, first), ...images.slice(first + 1)] : images;
}

function decodeEntities(text){
    return text.replace(/&(?:#(\d{1,7})|#x([0-9a-f]{1,6})|([a-z]{2,6}));/gi, (whole, decimal, hex, name) => {
        if(name) return NAMED_ENTITIES[name.toLowerCase()] ?? whole;
        const point = decimal ? Number(decimal) : parseInt(hex, 16);
        return point > 0 && point <= 0x10ffff && (point < 0xd800 || point > 0xdfff) ? String.fromCodePoint(point) : whole;
    });
}

function stripHtml(html){
    let out = html.slice(0, DESCRIPTION_START).replace(BREAK_TAG, '\n');
    let previous;
    do {
        previous = out;
        // No markup ends behind the last bracket, and searching there again is slow.
        const end = out.lastIndexOf('>') + 1;
        out = out.slice(0, end).replace(/<[^>]*>/g, '') + out.slice(end);
    } while(out !== previous);
    return decodeEntities(out).trim();
}

// A newer document's words stand on the page as written. A card has one line for
// them, so markup goes here; a lone "<" between words stays.
function withoutMarkup(words){
    return decodeEntities(words.slice(0, DESCRIPTION_START).replace(BREAK_TAG, '\n').replace(/<\/?[a-z][a-z0-9]*(?:\s[^<>]*)?\/?>/gi, ''));
}

/**
 * Where a token's description keeps its document.
 *
 * @param {string} description the description on the chain
 * @param {string} coin the coin code of the token's page
 * @returns {{action?: object, url?: string, inscription?: boolean, expectedHash?: string}|null}
 */
function documentTarget(description, coin){
    if(typeof description !== 'string') return null;
    const action = actionTarget(description, coin);
    if(action) return { action };
    // The page's rule needs a browser helper for a short inscription id, so the
    // icon resolver, which knows both forms, answers for that lane.
    const source = /^\s*ord:/i.test(description) ? resolveDescriptionToSource(description) : null;
    if(source) return { url: source.url, inscription: true };
    let url = null;
    try { url = httpsUrl(tokenInfo_metadataUrl(description) || ''); } catch(_){ /* no document */ }
    return url ? { url, expectedHash: tokenInfo_expectedHash(description) } : null;
}

/**
 * A description that is itself the picture: a web address of an image, or the
 * bytes written into the description.
 */
function directPicture(description){
    const source = typeof description === 'string' ? resolveDescriptionToSource(description) : null;
    if(!source) return null;
    if(source.scheme === 'stamp') return { bytes: Buffer.from(source.data, 'base64') };
    const url = ['image_url', 'imgur'].includes(source.scheme) ? httpsUrl(source.url) : null;
    return url ? { url } : null;
}

// True for a description that only leads somewhere, which a reader should not see.
function isLinkedDescription(description){
    const text = String(description).trim();
    const web = tokenInfo_jsonPattern().test(text) || /^https?:\/\//i.test(text);
    if(!web && !/^(ord|ipfs|ar|stamp):/i.test(text) && !ACTION_REF.test(text)) return false;
    return !/\s/.test((web ? text.split(';')[0] : text.replace(/^(ord|ipfs|ar|stamp):/i, '')).trim());
}

/**
 * What a token's document says: its description as plain text and the pictures
 * it names, the one the page shows first.
 *
 * @param {*} doc the parsed document
 * @param {string} coin the coin code of the token's page
 * @returns {{description: string|null, pictures: object[]}|null} null when the page reads nothing from it
 */
function readDocument(doc, coin){
    if(doc === null || typeof doc !== 'object' || Array.isArray(doc)) return null;
    const legacy = isLegacyDocument(doc);
    const words = legacy ? textValue(doc.description) : doc.description;
    if(legacy && typeof words === 'string' && words.length > MAX_LEGACY_DESCRIPTION_CHARS) return null;
    let description = typeof words === 'string' ? words : null;
    if(description) description = legacy ? stripHtml(description) : withoutMarkup(description);
    const images = stageOrder(legacy ? legacyImages(doc) : entries(doc.images));
    return { description: description || null, pictures: images.map(entry => pictureTarget(entry, coin)).filter(Boolean) };
}

module.exports = { documentTarget, directPicture, isLinkedDescription, readDocument, actionTarget, MAX_METADATA_BYTES };
