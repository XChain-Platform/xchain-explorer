/*********************************************************************
 *
 * Copyright © 2025–2026 Dankest, LLC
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
 * IconResolver
 *
 * Pure description-parsing logic for the icon worker. Mirrors the
 * priority chain the token page runs in content/js/xchain/token_info.js,
 * token_media.js and token_content.js, so the server-side pipeline picks
 * the same source the asset/token page would.
 *
 * Functions in this file do NOT make network calls; they just classify
 * the description and tell the caller what to fetch (or what inline
 * bytes are already encoded).
 *
 ********************************************************************/
const { tokenInfo_jsonPattern, tokenInfo_expectedHash } = require('../content/js/xchain/token_info.js');   // the page's own JSON-link rule

// The one IPFS gateway this service resolves ipfs: through, root-addressed
// (`<gateway><hash>`, no /ipfs/ path segment). Held as a constant because the
// page must agree with it: content/js/xchain/token_info.js resolves ipfs:
// descriptions and content/js/xchain/token_legacy.js rewrites ipfs:// image
// entries against the SAME gateway, and a page pointed at a different one renders
// an icon the worker failed to fetch. Change all three files together.
const IPFS_GATEWAY = 'https://ipfsc.crystalsuite.com/';

// The `action:` on-chain TIS reference grammar, the language of the page's
// actionRefToRawPath. The cases are spelt out instead of using /i, so the rule is
// exact in ASCII and no letter of another alphabet folds into it.
const ACTION_REF_RE =
    /^[Aa][Cc][Tt][Ii][Oo][Nn]:(([Bb][Tt][Cc]|[Ll][Tt][Cc]|[Dd][Oo][Gg][Ee]):)?([0-9]+)$/;

/**
 * Classify a token description into an icon source.
 *
 * Returns an object describing what to fetch (or null if there is
 * nothing fetchable):
 *
 *   { scheme: 'stamp',       data: '<base64 image bytes>' }
 *   { scheme: 'ord',         url:  'https://inscription-decoder.../api/image?...' }
 *   { scheme: 'ipfs',        url:  'https://ipfsc.crystalsuite.com/<hash>' }
 *   { scheme: 'arweave',     url:  'https://arweave.net/<hash>' }    // ar:HASH form
 *   { scheme: 'arweave_url', url:  'https://arweave.net/<hash>' }    // bare https://arweave.net/...
 *   { scheme: 'imgur',       url:  'https://i.imgur.com/<image>' }
 *   { scheme: 'json_url',    url:  'https://.../something.json' }
 *   { scheme: 'image_url',   url:  'https://.../something.png' }
 *   { scheme: 'action', coin: 'BTC'|null, index: '<action_index>' }
 *
 * The `action` descriptor is the odd one out: it carries no URL, because the
 * bytes are not on the network at all. They are the FILE action's stored bytes in
 * the colocated decoder DB, the same bytes the token page fetches same-origin
 * from /{COIN}/api/file/{index}/raw. The caller reads them (icons/chain.js), not
 * this classifier, which still makes no calls of any kind.
 */
function resolveDescriptionToSource(description){
    if(typeof description !== 'string') return null;
    const desc = description.trim();
    if(desc === '') return null;

    for(const branch of DESCRIPTION_BRANCHES){
        const source = branch(desc);
        if(source !== undefined) return source;
    }
    return null;
}

// 0. action:<index> / action:<COIN>:<index>: an on-chain TIS document, the
// format the platform's Token Information Standard promotes. See
// xchain-documentation/protocol/token-information-standard.md#on-chain-format-action-index.
// The token page resolves it live (actionRefToRawPath, content/js/xchain/token_media.js)
// and this file's whole contract is to pick the source that page would, so it
// has to match the page's regex exactly: same three sibling tickers, same
// digits-only index, and the sibling coin's network tier supplied by the caller
// (which knows the flavor) rather than guessed here. Placed FIRST because it is
// an exact-form match, so no later branch can shadow it. ACTION_REF_RE is the
// shared grammar the icon worker's re-stale predicate also compiles, so the
// two can never disagree about what "an action: description" is.
function actionSource(desc){
    const act = ACTION_REF_RE.exec(desc);
    if(act)
        return { scheme: 'action', coin: act[2] ? act[2].toUpperCase() : null, index: act[3] };
    return undefined;
}

// 6. stamp:base64data: embedded image bytes
function stampSource(desc){
    if(!/^stamp:/i.test(desc)) return undefined;
    const b64 = desc.replace(/^stamp:/i, '').trim();
    if(b64 === '') return null;
    // Validate that the base64 actually decodes. Corrupt stamps are
    // unrecoverable, so don't waste retry slots on them.
    if(!/^[A-Za-z0-9+/=_-]+$/.test(b64)) return null;
    try {
        const buf = Buffer.from(b64, 'base64');
        if(buf.length === 0) return null;
    } catch (e){
        return null;
    }
    return { scheme: 'stamp', data: b64 };
}

// 1. ord:HASH: Ordinals inscription, resolved via the inscription decoder
function ordSource(desc){
    if(!/^ord:/i.test(desc)) return undefined;
    let hash = desc.replace(/^ord:/i, '').trim();
    if(hash === '') return null;
    if(hash.length !== 64){
        // Convert from base64 to hex
        const buf = tryBase64Decode(hash);
        if(buf === null || buf.length === 0) return null;
        hash = buf.toString('hex');
    }
    return { scheme: 'ord', url: 'https://inscription-decoder.vercel.app/api/image?type=json&tx=' + hash };
}

// 2. ipfs:HASH or ipfs://HASH: IPFS gateway
function ipfsSource(desc){
    if(!/^ipfs:/i.test(desc)) return undefined;
    const hash = desc.replace(/^ipfs:(\/\/)?/i, '').trim();
    if(hash === '') return null;
    return { scheme: 'ipfs', url: IPFS_GATEWAY + hash };
}

// 3. ar:HASH: Arweave gateway
function arweaveSource(desc){
    if(!/^ar:/i.test(desc)) return undefined;
    const hash = desc.replace(/^ar:/i, '').trim();
    if(hash === '') return null;
    return { scheme: 'arweave', url: 'https://arweave.net/' + hash };
}

// 7. imgur formats. Accepts:
//   imgur/<image>[;<title>]
//   imgur.com/<image>
//   imgur.com/a/<image>           (album short)
//   imgur.com/gallery/<image>     (gallery short)
//   https?://imgur.com/<image>
//   https?://imgur.com/a/<image>
//   https?://imgur.com/gallery/<image>
// Direct image URLs at i.imgur.com (https://i.imgur.com/...) are NOT
// matched here; they fall through to the bare-image-URL branch.
function imgurSource(desc){
    if(!/^(?:https?:\/\/)?imgur(\.com)?\//i.test(desc)) return undefined;
    const rest = desc.replace(/^(?:https?:\/\/)?imgur(\.com)?\//i, '');
    let name = rest.split(';')[0].trim();
    // Strip imgur path prefixes that point at album/gallery pages so we
    // end up with the bare image code (the album/gallery code usually IS
    // a valid direct image code on i.imgur.com).
    name = name.replace(/^(?:a|gallery)\//i, '');
    if(name === '') return null;
    return { scheme: 'imgur', url: 'https://i.imgur.com/' + name };
}

// 8. Pointers to non-image media: can't generate an icon from these
function nonImageMediaSource(desc){
    if(/^(youtube|soundcloud)\//i.test(desc)) return null;
    return undefined;
}

// 4. Bare arweave URL: strip the legacy /x.json suffix that no longer works
function arweaveUrlSource(desc){
    if(!/^https?:\/\/arweave\.net\//i.test(desc)) return undefined;
    let url = desc.replace(/^(https?:\/\/arweave\.net\/[^\/?#]+)\/x\.json(?=;|$)/i, '$1');
    url = url.split(';')[0];   // strip ;hash suffix if any
    const expectedHash = tokenInfo_expectedHash(desc);
    return { scheme: 'arweave_url', url, ...(expectedHash ? { expectedHash } : {}) };
}

// 5. URL ending in .json (optional ";<sha256>" suffix), by the page's tokenInfo_jsonPattern
function jsonUrlSource(desc){
    if(!tokenInfo_jsonPattern().test(desc)) return undefined;
    let url = desc.split(';')[0];
    // Force https, matching tokenInfo_getJsonUrl (content/js/xchain/token_info.js),
    // which builds this lane as 'https://' + desc-without-scheme and has no http
    // path at all (its /relay? retry reuses the same https URL). Keeping http made
    // the page and the worker fetch two different documents for one
    // description. http-only JSON origins now fail on
    // both sides rather than disagreeing.
    url = 'https://' + url.replace(/^https?:\/\//i, '');
    const expectedHash = tokenInfo_expectedHash(desc);
    return { scheme: 'json_url', url, ...(expectedHash ? { expectedHash } : {}) };
}

// 9. Bare image URL: recognized by extension on the path component.
// Leave svg out: the decoder refuses SVG, so a bare .svg resolves to no icon rather than a fetch.
function imageUrlSource(desc){
    if(!/^https?:\/\//i.test(desc)) return undefined;
    const url  = desc.split(';')[0];
    const path = (() => {
        try { return new URL(url).pathname; } catch (e) { return ''; }
    })();
    const dot = path.lastIndexOf('.');
    const ext = dot >= 0 ? path.slice(dot + 1).toLowerCase() : '';
    if(['png','jpg','jpeg','gif','webp'].includes(ext)){
        return { scheme: 'image_url', url };
    }
    return undefined;
}

// Branches in the page's order: action:, then the metadata lanes tokenInfo_getJsonUrl
// (content/js/xchain/token_info.js) fetches first, then the forms it never fetches as
// metadata; reordering this makes the listing icon and the page pick different sources.
const DESCRIPTION_BRANCHES = [
    actionSource, ordSource, ipfsSource, arweaveSource, arweaveUrlSource, jsonUrlSource,
    stampSource, imgurSource, nonImageMediaSource, imageUrlSource,
];

/**
 * Every picture an info file (CIP25/TIS-style JSON) names, the best for an icon first:
 *   1. images[] entries of type "icon": 256x256, else the smallest larger one, else the
 *      largest smaller one, else one without a size; then an entry of no known type named
 *      just "icon", with or without a size; then one whose name or role ends a word in "icon";
 *      then those of all three whose size says that they are not square
 *   2. top-level "icon", then "image" (in the old format the small picture of the token)
 *   3. images[] entries of type "large", then "standard"
 *   4. top-level "image_large" (old format)
 *   5. images[] entries of type "hires", then top-level "image_large_hd"
 *   6. any other images[] entry
 * web/src/tis/iconEntry.js and content/js/xchain/token_content.js take the icon by the same rule, and
 * test/unit/icons/icon_choice.test.js holds the three together. ipfs: and ar: prefixes become gateway addresses.
 *
 * @param {*} json the parsed info file
 * @returns {string[]} addresses, each once
 */
function iconAddresses(json){
    if(json === null || typeof json !== 'object') return [];
    const entries = imagesWithActionRefs(json).filter(img => img && typeof img === 'object' && img.data);
    const ofType = (type) => entries.filter(img => typeOf(img) === type);
    const icons = [...bySize(ofType('icon')), ...bySize(entries.filter(isNamedIcon)), ...entries.filter(saysIcon)];
    const wanted = [
        ...icons.filter(img => iconRank(img.size) < NOT_SQUARE), ...icons,
        { data: json.icon }, { data: json.image },
        ...ofType('large'), ...ofType('standard'),
        { data: json.image_large },
        ...ofType('hires'),
        { data: json.image_large_hd },
        ...entries
    ];
    return [...new Set(wanted.map(({ data }) => rewriteSchemeUrl(data)).filter(Boolean))];
}

const KNOWN_TYPES = ['icon', 'large', 'standard', 'hires'];
const ICON_NAME = /^icon(?:[\s_-]*\d+(?:\s*[x×]\s*\d+)?(?:\s*px)?)?$/i;
const SAYS_ICON = /icon(?![a-z])/i;
const ICON_SIDE = 256;
// A picture counts as square up to this much longer than wide, or wider than high.
const SQUARE = 1.25;
const SMALLER = 1e6;
const UNKNOWN_SIZE = 2e6;
const NOT_SQUARE = 3e6;

const ONE_SIZE = /^(\d{1,5})(?:x(\d{1,5}))?$/;

// Lower is better: 256x256, then larger ones upwards, then smaller ones downwards, by the longer
// side; then no size; then what is not square.
function sizeRank([, one, other = one]){
    const [short, long] = [Number(one), Number(other)].sort((a, b) => a - b);
    if(!long) return UNKNOWN_SIZE;
    if(short === ICON_SIDE && long === ICON_SIDE) return 0;
    return (long > short * SQUARE ? NOT_SQUARE : 0) + (long >= ICON_SIDE ? long - ICON_SIDE + 1 : SMALLER - long);
}

// Several sizes, such as "16x16 256x256", count with the best of them.
function iconRank(size){
    const text = ['string', 'number'].includes(typeof size) ? String(size).slice(0, 200).toLowerCase() : '';
    const sizes = text.replace(/px/g, ' ').replace(/\s*[x×]\s*/g, 'x').split(/[\s,;]+/).map(one => ONE_SIZE.exec(one)).filter(Boolean);
    return sizes.length ? Math.min(...sizes.map(sizeRank)) : UNKNOWN_SIZE;
}

const typeOf = (image) => typeof image.type === 'string' ? image.type.toLowerCase() : '';
const bySize = (images) => images.sort((a, b) => iconRank(a.size) - iconRank(b.size));

function isNamedIcon(image){
    return !KNOWN_TYPES.includes(typeOf(image)) &&
        [image.name, image.title, image.role].some(text => typeof text === 'string' && ICON_NAME.test(text.trim()));
}

// Such as "duck_icon.jpg": good for the icon when nothing better is named, and still a picture.
function saysIcon(image){
    return !KNOWN_TYPES.includes(typeOf(image)) &&
        [image.name, image.role].some(text => typeof text === 'string' && SAYS_ICON.test(text));
}

/** An icon of the token, by its type or its name. The page's rule is isIconEntry in web/src/tis/iconEntry.js. */
const isIconEntry = (image) => typeOf(image) === 'icon' || isNamedIcon(image);

// What an info file is known by. Any other JSON is some server's own answer.
const INFO_KEYS = new Set(['asset', 'token', 'tick', 'name', 'description', 'images', 'image', 'icon', 'image_large',
    'image_large_hd', 'audio', 'video', 'files', 'website', 'owner', 'contact', 'social', 'category', 'pgpsig']);

// A data_ref that is a real action reference takes the place of data, as on the token
// page; any other data_ref leaves data alone.
function imagesWithActionRefs(json){
    return (Array.isArray(json.images) ? json.images : []).map(img => {
        const ref = img && typeof img === 'object' && typeof img.data_ref === 'string' ? img.data_ref.trim() : '';
        return ACTION_REF_RE.test(ref) ? Object.assign({}, img, { data: ref }) : img;
    });
}

/**
 * Translate ipfs:// and ar: prefixes (which can appear inside CIP25/TIS
 * image-array data fields) to gateway URLs. Pass-through for plain URLs.
 */
function rewriteSchemeUrl(url){
    if(typeof url !== 'string') return null;
    const u = url.trim();
    if(u === '') return null;

    if(/^ipfs:\/\//i.test(u))
        return IPFS_GATEWAY + u.replace(/^ipfs:\/\//i, '');

    if(/^ipfs:/i.test(u))
        return IPFS_GATEWAY + u.replace(/^ipfs:/i, '');

    if(/^ar:/i.test(u))
        return 'https://arweave.net/' + u.replace(/^ar:/i, '');

    return u;
}

/**
 * Best-effort base64 decode. Returns Buffer on success or null on
 * obvious garbage (length not a multiple of 4 after padding, illegal
 * characters, etc.). Used for ord: descriptions where the hash may be
 * either 64-char hex or base64-encoded raw bytes.
 */
function tryBase64Decode(s){
    if(typeof s !== 'string') return null;
    // Buffer.from with 'base64' silently ignores invalid chars, so do a strict check first
    if(!/^[A-Za-z0-9+/=_-]+$/.test(s)) return null;
    try {
        const buf = Buffer.from(s, 'base64');
        if(buf.length === 0) return null;
        return buf;
    } catch (e){
        return null;
    }
}

module.exports = {
    resolveDescriptionToSource,
    iconAddresses,
    isIconEntry,
    rewriteSchemeUrl,
    INFO_KEYS,
};
