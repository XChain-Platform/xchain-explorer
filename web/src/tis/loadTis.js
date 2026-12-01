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

import { resolveTisDataRefs } from './dataRefs.js';
import { apiClient } from '../api/client.js';
import { isLegacyTis, legacyJsonToTis } from './legacyTis.js';
import { expectedHash, metadataUrl } from './metadataUrl.js';

function result(state, tis, pinned) {
    return { state, tis, pinned };
}

function parseObject(text) {
    try {
        const value = JSON.parse(text);
        return value !== null && typeof value === 'object' && !Array.isArray(value)
            ? value
            : null;
    } catch {
        return null;
    }
}

function hex(bytes) {
    return Array.from(new Uint8Array(bytes), (byte) => byte.toString(16).padStart(2, '0')).join('');
}

export async function hashMatches(text, expected, subtle = globalThis.crypto?.subtle) {
    if (!expected) return true;
    if (!subtle || typeof subtle.digest !== 'function') return false;
    const bytes = new TextEncoder().encode(text);
    return hex(await subtle.digest('SHA-256', bytes)) === expected.toLowerCase();
}

export function createMetadataReader({
    client = apiClient,
    fetch = (...args) => globalThis.fetch(...args),
} = {}) {
    return async ({ url, coin, tick }) => {
        const target = url.startsWith('/')
            ? url
            : client.url('relay', {}, { url, coin, tick });
        const response = await fetch(target, { signal: AbortSignal.timeout(10000) });
        return { status: response.status, text: await response.text() };
    };
}

export async function loadTis(description, options = {}) {
    let pinned = false;

    try {
        const { coin, tick, rawPath, ordUrl, subtle } = options || {};
        const hash = expectedHash(description);
        pinned = Boolean(hash);
        const url = metadataUrl(description, { rawPath, ordUrl });
        if (!url) return result('none', null, pinned);

        const readMetadata = options.readMetadata || createMetadataReader(options);
        const { status, text } = await readMetadata({ url, coin, tick });
        const parsed = parseObject(text);
        if (status === 502 && parsed?.code === 'RELAY_HASH_MISMATCH') {
            return result('unverified', null, pinned);
        }
        if (!(status >= 200 && status < 300) || !parsed) {
            return result('error', null, pinned);
        }
        if (!(await hashMatches(text, hash, subtle))) {
            return result('unverified', null, pinned);
        }

        const tis = isLegacyTis(parsed) ? legacyJsonToTis(parsed) : parsed;
        return result('ok', resolveTisDataRefs(tis, { pageCoin: coin, rawPath }), pinned);
    } catch {
        return result('error', null, pinned);
    }
}
