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

export async function loadTis(description, options = {}) {
    let pinned = false;

    try {
        const { coin, tick, readMetadata, rawPath, ordUrl } = options || {};
        pinned = Boolean(expectedHash(description));
        const url = metadataUrl(description, { rawPath, ordUrl });
        if (!url) return result('none', null, pinned);

        const { status, text } = await readMetadata({ url, coin, tick });
        const parsed = parseObject(text);
        if (status === 502 && parsed?.code === 'RELAY_HASH_MISMATCH') {
            return result('unverified', null, pinned);
        }
        if (!(status >= 200 && status < 300) || !parsed) {
            return result('error', null, pinned);
        }

        const tis = isLegacyTis(parsed) ? legacyJsonToTis(parsed) : parsed;
        return result('ok', resolveTisDataRefs(tis, { pageCoin: coin, rawPath }), pinned);
    } catch {
        return result('error', null, pinned);
    }
}
