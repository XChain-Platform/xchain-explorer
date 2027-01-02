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
 * XChain Explorer - what the icon worker reads from the databases
 *
 * The tokens that name a picture, and the bytes of files stored on the chain.
 * Everything here only reads.
 *
 ********************************************************************/

'use strict';

const { TOKEN_STEP_QUERY, tickerNamesQuery, tokensByNameQuery } = require('../db/icon_sql.js');
const { CardBudget } = require('../share/budget.js');
const { fileBytes } = require('../share/file_bytes.js');
const { resolveDescriptionToSource } = require('./resolver.js');

const STEP = 1000;
const NAMES_AT_ONCE = 200;
// A short rest between two steps leaves the database to the others.
const REST_MS = 25;
const NETWORK_OF = { '': 'mainnet', T: 'testnet', R: 'regtest' };

const sleep = (ms) => new Promise((resolve) => { setTimeout(resolve, ms); });

class Chain {
    constructor(db, { step = STEP, restMs = REST_MS } = {}){
        Object.assign(this, { db, step, restMs });
    }

    /** Every blockchain and network this machine has a database for. */
    places(){
        return Object.keys(this.db.pools || {}).map((coin) => {
            const match = /^([TR]?)(BTC|LTC|DOGE)$/.exec(coin);
            return match && { coin, base: match[2], network: NETWORK_OF[match[1]] };
        }).filter(Boolean);
    }

    async rows(coin, query, args){
        const rows = await this.db.doQuery({ coin, data: {} }, query, args);
        // An answer that is no list must never read as "there are no tokens".
        if(!Array.isArray(rows)) throw new Error('the database gave no answer');
        return rows;
    }

    /**
     * Every token whose description names a picture, a step at a time.
     *
     * @yields {{seen: number, tokens: Array<{tick: string, description: string}>}}
     */
    async *tokens(coin){
        let after = 0;
        for(;;){
            const rows = await this.rows(coin, TOKEN_STEP_QUERY, [after, this.step]);
            const named = rows.filter(row => resolveDescriptionToSource(row.description));
            const tokens = [];
            if(named.length){
                const names = new Map((await this.rows(coin, tickerNamesQuery(named.length), named.map(row => row.tick_id)))
                    .map(row => [String(row.id), row.tick]));
                for(const row of named){
                    const tick = names.get(String(row.tick_id));
                    if(tick != null) tokens.push({ tick: String(tick), description: row.description });
                }
            }
            yield { seen: rows.length, tokens };
            if(rows.length < this.step) return;
            after = rows[rows.length - 1].id;
            await sleep(this.restMs);
        }
    }

    /** What these tokens say today. A token that is not on the chain now is missing. */
    async descriptions(coin, ticks){
        const found = new Map();
        for(let at = 0; at < ticks.length; at += NAMES_AT_ONCE){
            const some = ticks.slice(at, at + NAMES_AT_ONCE);
            for(const row of await this.rows(coin, tokensByNameQuery(some.length), some)) found.set(String(row.tick), row.description);
        }
        return found;
    }

    /** The bytes of a file on the chain. "action:DOGE:5" on a test network means that of TDOGE. */
    async file(coin, { coin: base, index }){
        const from = base ? coin.replace(/(?:BTC|LTC|DOGE)$/, '') + base : coin;
        const bytes = await fileBytes(this.db, new CardBudget(), from, Number(index));
        if(!bytes) throw new Error(`no readable file ${from}:${index}`);
        return bytes;
    }
}

module.exports = { Chain };
