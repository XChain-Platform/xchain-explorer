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
 * XChain Explorer - the tokens whose card never shows a picture
 *
 ********************************************************************/

'use strict';

const fsp = require('fs').promises;

const RECHECK_MS = 10 * 1000;
const MAX_LIST_BYTES = 1024 * 1024;

/** One token a line, "BTC/NAME" for one chain or "NAME" for all; "#" starts a remark. */
function readList(text){
    return new Set(text.split(/\r?\n/).map(line => line.trim()).filter(line => line && !line.startsWith('#')));
}

class PlainTokens {
    constructor(file, { fs = fsp, now = Date.now, log = null } = {}){
        Object.assign(this, { file, fs, now, log, list: new Set(), stamp: null, checkedAt: -Infinity });
    }

    async refresh(){
        try {
            const stat = await this.fs.stat(this.file);
            const stamp = `${stat.ino}:${stat.size}:${stat.mtimeMs}`;
            if(stamp === this.stamp) return;
            if(stat.size > MAX_LIST_BYTES) throw new Error('list too long');
            this.list = readList(await this.fs.readFile(this.file, 'utf8'));
            this.stamp = stamp;
        } catch(error){
            // The last list that could be read stays in force.
            if(this.log) this.log.warn('SHARE_PLAIN_LIST_UNREADABLE', { err: error && error.message });
        }
    }

    /** Whether the list could be read at least once; until then has() says no to every token. */
    async known(){
        if(this.now() - this.checkedAt >= RECHECK_MS){
            this.checkedAt = this.now();
            this.checking = this.refresh();
        }
        await this.checking;
        return this.stamp !== null;
    }

    async has(coin, tick){
        await this.known();
        return this.list.has(tick) || this.list.has(`${coin}/${tick}`);
    }
}

module.exports = { PlainTokens, readList };
