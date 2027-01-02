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
 * XChain Explorer - from a description to the picture of an icon
 *
 * Follows what the owner wrote on the chain: a picture, or an info file that names
 * pictures. An icon named in the info file wins, then the large picture; the next
 * one is tried when one cannot be had.
 *
 ********************************************************************/

'use strict';

const { resolveDescriptionToSource, iconAddresses, INFO_KEYS } = require('./resolver.js');
const { sha256 } = require('./names.js');

const MAX_ADDRESSES = 6;
const MAX_DEPTH = 2;
const MAX_INFO_BYTES = 2 * 1024 * 1024;

const shortHash = (text) => sha256(text).slice(0, 16);

function inlineBytes(address){
    const match = /^data:[^,]{0,200};base64,([\s\S]*)$/i.exec(address);
    const bytes = match ? Buffer.from(match[1], 'base64') : null;
    if(!bytes || !bytes.length) throw new Error('inline picture unreadable');
    return bytes;
}

// An info file, or null for anything else.
function infoFile(bytes){
    if(bytes.length > MAX_INFO_BYTES || !/^\uFEFF?\s*\{/.test(bytes.toString('utf8', 0, 200))) return null;
    try {
        const doc = JSON.parse(bytes.toString('utf8').replace(/^\uFEFF/, ''));
        return doc && typeof doc === 'object' ? doc : null;
    } catch(_){
        return null;
    }
}

function sourceOf(address){
    if(/^data:/i.test(address)) return { scheme: 'data', url: address };
    const source = resolveDescriptionToSource(address);
    if(!source) return { scheme: 'image_url', url: address };
    // The address itself, whatever a description would make of it.
    return /^https?:/i.test(address) && ['image_url', 'arweave_url'].includes(source.scheme) ? { ...source, url: address } : source;
}

async function bytesOf(source, tools){
    if(source.scheme === 'action') return tools.file(source);
    if(source.scheme === 'stamp') return Buffer.from(source.data, 'base64');
    if(source.scheme === 'data') return inlineBytes(source.url);
    return tools.fetch(source.url, source.expectedHash);
}

// The first picture of the list that can be had. When the one behind today's icon
// fails, the icon stays as it is instead of changing to the next picture.
async function firstOf(addresses, tools, depth){
    let failure = null;
    for(const address of addresses.slice(0, MAX_ADDRESSES)){
        const from = shortHash(address);
        try {
            const found = await fromSource(sourceOf(address), { ...tools, madeFrom: null }, depth);
            if(found.none) throw new Error(found.none);
            return { ...found, from, failure };
        } catch(error){
            // No room in this hour says nothing about the picture, so no other one takes its place.
            if(error.notNow || tools.madeFrom === from) throw error;
            failure = failure || error.message;
        }
    }
    throw new Error(failure);
}

async function fromSource(source, tools, depth){
    const bytes = await bytesOf(source, tools);
    const doc = infoFile(bytes);
    if(!doc) return { icon: await tools.make(bytes), from: shortHash(source.url || source.scheme), failure: null };
    if(depth <= 0) throw new Error('an info file inside an info file');
    const addresses = iconAddresses(doc);
    if(addresses.length) return firstOf(addresses, tools, depth - 1);
    // A server's own error message can be JSON too, and it says nothing about the token.
    if(!Object.keys(doc).some(key => INFO_KEYS.has(key.toLowerCase()))) throw new Error('not an info file');
    return { none: 'the info file names no picture' };
}

/**
 * @param {string} description what the chain says about the token
 * @param {object} tools fetch(url, hash) and file({coin, index}) answer bytes, make(bytes) turns
 *        them into an icon; each throws when it cannot. madeFrom is what today's icon was made from.
 * @returns {Promise<{icon: object, from: string, failure: string|null}|{none: string}>} none: the
 *          owner names no picture. Throws when a named picture could not be had.
 */
async function findIcon(description, tools){
    const source = resolveDescriptionToSource(description);
    return source ? fromSource(source, tools, MAX_DEPTH) : { none: 'the description names no picture' };
}

module.exports = { findIcon };
