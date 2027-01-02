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
 * XChain Explorer - the settings of the link previews
 *
 * Read once when the routes are mounted. Every one has a default. Drawing is off by
 * default; a server that should draw the pictures sets EXPLORER_SHARE_CARDS=1.
 *
 ********************************************************************/

'use strict';

const os = require('os');
const path = require('path');

const MEGABYTE = 1024 * 1024;

function positive(value, fallback){
    const parsed = parseInt(value, 10);
    return Number.isFinite(parsed) && parsed > 0 ? parsed : fallback;
}

// The public address the tags name. Never taken from a request's Host header.
function publicOrigin(value){
    try {
        const url = new URL(String(value || ''));
        return ['https:', 'http:'].includes(url.protocol) ? url.origin : null;
    } catch(_){
        return null;
    }
}

/**
 * @param {object} env the live environment view of src/config.js
 */
function shareSettings(env){
    return {
        // The built page Apache serves; the tags are written into a copy of it.
        indexFile:    env.EXPLORER_SHARE_INDEX_FILE || '/srv/xchain-web/explorer/current/index.html',
        origin:       publicOrigin(env.EXPLORER_SHARE_ORIGIN) || 'https://explorer.xchain.io',
        // Off unless switched on: pages keep their own words and show the general picture.
        drawing:      /^(?:1|on|true|yes)$/i.test(String(env.EXPLORER_SHARE_CARDS ?? '').trim()),
        cacheDir:     env.EXPLORER_SHARE_CARD_DIR || path.join(os.tmpdir(), 'xchain-share-cards'),
        cacheBytes:   positive(env.EXPLORER_SHARE_CARD_DIR_MB, 500) * MEGABYTE,
        plainTokens:  env.EXPLORER_SHARE_PLAIN_TOKENS_FILE || path.join(__dirname, 'plain_tokens.txt')
    };
}

module.exports = { shareSettings };
