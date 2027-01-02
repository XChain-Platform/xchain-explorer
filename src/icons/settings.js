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
 * XChain Explorer - token icon settings
 *
 * Two settings matter: EXPLORER_ICON_WORKER switches the worker on, and
 * EXPLORER_ICON_DIR names the folder of the icons. Every explorer serves the icons
 * it finds in that folder, whether the worker runs beside it or the folder is a copy.
 *
 ********************************************************************/

'use strict';

const path = require('path');

// Outside every release folder, and the folder the service file lets the worker write to.
const DEFAULT_DIR = '/var/lib/xchain-icons';

const isOn = (value) => /^(?:1|on|true|yes)$/i.test(String(value ?? '').trim());

/**
 * @param {object} env the live environment view of src/config.js
 */
function iconSettings(env){
    const dir = env.EXPLORER_ICON_DIR || DEFAULT_DIR;
    if(!path.isAbsolute(dir)) throw new Error('EXPLORER_ICON_DIR must be an absolute path');
    return {
        on:          isOn(env.EXPLORER_ICON_WORKER),
        dir:         path.resolve(dir),
        // The tokens whose link card shows no picture have no icon either.
        plainTokens: env.EXPLORER_SHARE_PLAIN_TOKENS_FILE || path.join(__dirname, '..', 'share', 'plain_tokens.txt')
    };
}

module.exports = { iconSettings, DEFAULT_DIR };
