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
 ********************************************************************/

'use strict';

const { expect } = require('chai');
const sqlOf = require('../../../src/db/icon_sql.js');
const { Chain } = require('../../../src/icons/chain.js');
const { standInHost, plainFile } = require('../share/support/stand_ins.js');

// A tokens table that answers the three statements the worker has, and counts them.
function standInTable(count, every){
    const reads = [];
    const words = (id) => every && id % every === 0 ? `https://a.example/${id}.png` : id % 2 ? null : 'words';
    const db = { pools: { BTC: {}, TDOGE: {}, RLTC: {}, CONFIG: {} }, async doQuery({ coin }, sql, args){
        reads.push({ coin, sql, args });
        if(sql === sqlOf.TOKEN_STEP_QUERY){
            const [after, limit] = args;
            const from = Number(after) + 1;
            return Array.from({ length: Math.max(0, Math.min(limit, count - from + 1)) }, (_, n) => ({ id: BigInt(from + n), tick_id: BigInt(from + n), description: words(from + n) }));
        }
        if(/FROM index_tickers WHERE id IN/.test(sql)) return args.map(id => ({ id, tick: 'T' + id }));
        return args.filter(tick => tick !== 'GONE').map(tick => ({ tick, description: 'now' }));
    } };
    return { db, reads, chain: new Chain(db, { restMs: 0 }) };
}

async function walk(chain){
    const tokens = [];
    let seen = 0;
    for await (const step of chain.tokens('BTC')){ seen += step.seen; tokens.push(...step.tokens); }
    return { seen, tokens };
}

describe('icon worker: database', () => {
    it('reads 50,000 tokens without a picture in 51 short statements and asks for no name', async () => {
        const { reads, chain } = standInTable(50000, 0);
        expect(await walk(chain)).to.deep.equal({ seen: 50000, tokens: [] });
        expect(reads).to.have.length(51);
        expect(reads.every(({ sql, args }) => sql === sqlOf.TOKEN_STEP_QUERY && args[1] === 1000)).to.equal(true);
    });

    it('needs no more statements for a hundred pictures than for one', async () => {
        const one = standInTable(900, 900);
        const hundred = standInTable(900, 9);
        expect((await walk(one.chain)).tokens).to.have.length(1);
        expect((await walk(hundred.chain)).tokens).to.have.length(100);
        expect(one.reads).to.have.length(2);
        expect(hundred.reads).to.have.length(2);
    });

    it('asks what 450 tokens say today in three statements, and knows which are gone', async () => {
        const { reads, chain } = standInTable(0, 0);
        const answer = await chain.descriptions('BTC', [...Array.from({ length: 449 }, (_, n) => 'T' + n), 'GONE']);
        expect(answer.size).to.equal(449);
        expect(reads).to.have.length(3);
    });

    it('only reads', () => {
        for(const sql of [sqlOf.TOKEN_STEP_QUERY, sqlOf.tickerNamesQuery(3), sqlOf.tokensByNameQuery(3)])
            expect(sql).to.match(/^SELECT /).and.not.match(/\b(?:INSERT|UPDATE|DELETE|REPLACE|CREATE|ALTER|LOCK|FOR UPDATE)\b/i);
        const env = { EXPLORER_DISPLAY_ONLY: undefined, OTHER: 'x' };
        const config = require('../../../src/icons/worker_program.js').readOnly({ env, getConfig: () => 'same' });
        expect(config.env.EXPLORER_DISPLAY_ONLY).to.equal('1');
        expect(config.env.OTHER).to.equal('x');
        expect(config.getConfig()).to.equal('same');
    });

    it('takes an answer that is no list for a failure, never for "no tokens"', async () => {
        const chain = new Chain({ pools: {}, doQuery: async () => false });
        let error = null;
        try { await walk(chain); } catch(found){ error = found; }
        expect(error).to.be.an('error');
    });

    it('knows its places', () => {
        expect(standInTable(0, 0).chain.places()).to.deep.equal([{ coin: 'BTC', base: 'BTC', network: 'mainnet' },
            { coin: 'TDOGE', base: 'DOGE', network: 'testnet' }, { coin: 'RLTC', base: 'LTC', network: 'regtest' }]);
    });

    it('reads a file on the chain, also one of a sibling chain, and never an encrypted one', async () => {
        const bytes = Buffer.from('a picture');
        const { db } = standInHost({ files: { 5: plainFile('aa'), 6: plainFile('aa', { gated: 1 }) }, stored: { aa: { bytes } } });
        const chain = new Chain(db);
        expect((await chain.file('BTC', { coin: null, index: '5' })).equals(bytes)).to.equal(true);
        expect((await chain.file('BTC', { coin: 'LTC', index: '5' })).equals(bytes)).to.equal(true);
        for(const source of [{ coin: null, index: '6' }, { coin: null, index: '7' }, { coin: 'DOGE', index: '5' }]){
            let error = null;
            try { await chain.file('BTC', source); } catch(found){ error = found; }
            expect(error, JSON.stringify(source)).to.be.an('error');
        }
    });
});
