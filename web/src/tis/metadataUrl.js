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
 **********************************************************************/

import { actionRefTarget } from './dataRefs.js';

export const JSON_PATTERN = /\.json($|;|\?|#)/i;

function parseDescription(desc) {
    if (typeof desc !== 'string') desc = '';
    const http = /^http:\/\//i;
    const https = /^https:\/\//i;
    const ord = /^ord:/i;
    const ipfs = /^ipfs:/i;
    const ar = /^ar:/i;
    const arweave = /^https?:\/\/arweave\.net\//i;
    const action = /^action:(?:(BTC|LTC|DOGE):)?([0-9]+)$/i;

    if (typeof desc === 'string') {
        desc = desc
            .trim()
            .replace(/^(https?:\/\/arweave\.net\/[^/?#]+)\/x\.json(?=;|$)/i, '$1');
    }

    const parts = JSON_PATTERN.test(desc) || http.test(desc) || https.test(desc)
        ? desc.split(';')
        : undefined;

    return { desc, ord, ipfs, ar, arweave, action, parts };
}

function base64ToHex(value) {
    const raw = atob(value);
    let result = '';

    for (let index = 0; index < raw.length; index += 1) {
        const hex = raw.charCodeAt(index).toString(16);
        result += hex.length === 2 ? hex : `0${hex}`;
    }

    return result;
}

function getJsonUrl(info, rawPath, ordUrl, pageCoin) {
    const { desc, ord, ipfs, ar, arweave, action, parts } = info;

    if (action.test(desc)) {
        if (typeof rawPath !== 'function') return null;
        const target = actionRefTarget(desc, pageCoin);
        return rawPath(target.coin ?? null, target.index);
    }

    if (!(JSON_PATTERN.test(desc) || ipfs.test(desc) || ord.test(desc)
        || ar.test(desc) || arweave.test(desc))) {
        return null;
    }

    if (ipfs.test(desc)) {
        return `https://ipfsc.crystalsuite.com/${String(desc).replace(/^ipfs:(\/\/)?/i, '').trim()}`;
    }

    if (ord.test(desc)) {
        if (typeof ordUrl !== 'function') return null;
        let hash = String(desc).replace(ord, '').trim();
        if (hash.length !== 64) hash = base64ToHex(hash);
        return ordUrl(hash);
    }

    if (ar.test(desc)) {
        return `https://arweave.net/${String(desc).replace(ar, '').trim()}`;
    }

    if (arweave.test(desc)) return String(desc).split(';')[0];

    return `https://${parts[0].replace(/^https?:\/\//i, '')}`;
}

export function metadataUrl(desc, { rawPath, ordUrl, pageCoin } = {}) {
    return getJsonUrl(parseDescription(desc), rawPath, ordUrl, pageCoin);
}

export function isLinkedDescription(description) {
    const info = parseDescription(description);
    const linked = info.parts !== undefined || info.ord.test(info.desc) || info.ipfs.test(info.desc)
        || info.ar.test(info.desc) || info.arweave.test(info.desc) || info.action.test(info.desc);
    if (!linked) return false;
    const link = info.parts ? info.parts[0] : info.desc.replace(/^(ord|ipfs|ar):/i, '');
    return !/\s/.test(link.trim());
}

export function expectedHash(desc) {
    const info = parseDescription(desc);
    if (!(info.arweave.test(info.desc) || (info.parts && JSON_PATTERN.test(info.desc)))) {
        return null;
    }

    const semicolon = info.desc.lastIndexOf(';');
    if (semicolon < 0) return null;
    const suffix = info.desc.slice(semicolon + 1).trim();
    return /^[0-9a-f]{64}$/i.test(suffix) ? suffix.toLowerCase() : null;
}
