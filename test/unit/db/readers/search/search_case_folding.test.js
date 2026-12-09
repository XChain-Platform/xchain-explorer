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
 * Site search case handling. Ticks are stored upper-case in a case-sensitive
 * column, so a lower-case term must also bind its upper-cased prefix for the tick
 * match; tx hashes are lower-case hex, so a hex term binds lower-cased; addresses
 * bind exactly as typed. Counts and rows bind the same values, and the statement
 * count does not depend on the case of the term.
 *********************************************************************/

'use strict';

const { sinon, expect, makeConfig, makeDb } = require('../db_contract_meta.test/support/helpers.js');
const { withIndexProbe, panelCalls }       = require('./support/index_probe.js');

const squash = sql => String(sql).replace(/\s+/g, ' ').trim();

const cfgFor = (term, type) => makeConfig({
    coin: 'RTEST',
    data: { method: 'getSearch', search: term, type, sql: { limit: 10 } }
});

// Every count answers 1 so the typed page runs too.
async function run(term, type, indexes){
    const db   = makeDb();
    const stub = sinon.stub(db, 'doQuery').callsFake(withIndexProbe(async (config, query) =>
        /COUNT\(\*\)/.test(query) ? [{ count: 1 }] : [], indexes));
    await db.getSearch(cfgFor(term, type));
    return panelCalls(stub).map(call => ({ query: squash(call.args[1]), args: call.args[2] }));
}

const tokenCount = calls => calls.find(c => /COUNT\(\*\)/.test(c.query) && /index_tickers/.test(c.query));
const tokenPage  = calls => calls.find(c => !/COUNT\(\*\)/.test(c.query) && /index_tickers/.test(c.query));
const txCount    = calls => calls.find(c => /COUNT\(\*\)/.test(c.query) && /index_transactions/.test(c.query));
const txPage     = calls => calls.find(c => !/COUNT\(\*\)/.test(c.query) && /t2\.hash/.test(c.query));
const addrCount  = calls => calls.find(c => /COUNT\(\*\)/.test(c.query) && /index_addresses/.test(c.query));

describe('Database#getSearch tick match folds the term to upper case', function(){
    afterEach(() => sinon.restore());

    for(const tokenDescription of [false, true]){
        const label = 'with tokenDescription=' + tokenDescription;

        it('binds the typed and the upper-cased prefix for a lower-case term, ' + label, async function(){
            const calls = await run('xchain', 'token', { tokenDescription });
            const want  = tokenDescription ? ['xchain%', 'XCHAIN%', 'xchain%'] : ['xchain%', 'XCHAIN%'];
            expect(tokenCount(calls).args).to.deep.equal(want);
            expect(tokenPage(calls).args).to.deep.equal(want);
            for(const call of calls.filter(c => /index_tickers/.test(c.query)))
                expect(call.args, call.query).to.have.lengthOf((call.query.match(/\?/g) || []).length);
        });

        it('keeps each tick member an indexed prefix scan, ' + label, async function(){
            const calls = await run('Xchain', 'token', { tokenDescription });
            for(const call of calls.filter(c => /index_tickers/.test(c.query))){
                expect(call.query).to.not.match(/COLLATE|UPPER\(|LOWER\(|LIKE '%|LIKE \?\s*\|\|/i);
                expect((call.query.match(/t2\.tick LIKE \?/g) || []).length).to.equal(2);
                expect(call.args[0]).to.equal('Xchain%');
                expect(call.args[1]).to.equal('XCHAIN%');
            }
        });
    }

    it('emits the page as two bounded members unioned, for a lower-case term with no description index', async function(){
        const page = tokenPage(await run('xch', 'token', { tokenDescription: false }));
        expect(page.query).to.equal(
            'SELECT t2.tick, t1.description FROM ' +
            '((SELECT t1.id, LEFT(t2.tick, 250) AS tick_key FROM index_tickers t2 INNER JOIN tokens t1 ON (t1.tick_id=t2.id) WHERE t2.tick LIKE ? ORDER BY tick_key ASC, t1.id ASC LIMIT 10) UNION ' +
            '(SELECT t1.id, LEFT(t2.tick, 250) AS tick_key FROM index_tickers t2 INNER JOIN tokens t1 ON (t1.tick_id=t2.id) WHERE t2.tick LIKE ? ORDER BY tick_key ASC, t1.id ASC LIMIT 10)) hits ' +
            'INNER JOIN tokens t1 ON (t1.id=hits.id) LEFT JOIN index_tickers t2 ON (t2.id=t1.tick_id) ORDER BY hits.tick_key ASC, hits.id ASC LIMIT 10');
    });

    it('leaves an already upper-case term on the unchanged SQL and args', async function(){
        const calls = await run('XCHAIN', 'token', { tokenDescription: false });
        expect(tokenCount(calls).query).to.equal(
            'SELECT COUNT(*) AS count FROM (SELECT t1.id FROM index_tickers t2 INNER JOIN tokens t1 ON (t1.tick_id=t2.id) WHERE t2.tick LIKE ? LIMIT 100) bounded_matches');
        expect(tokenCount(calls).args).to.deep.equal(['XCHAIN%']);
        expect(tokenPage(calls).query).to.equal(
            'SELECT t2.tick, t1.description FROM index_tickers t2 INNER JOIN tokens t1 ON (t1.tick_id=t2.id) WHERE t2.tick LIKE ? ORDER BY t2.tick ASC LIMIT 10');
        expect(tokenPage(calls).args).to.deep.equal(['XCHAIN%']);
    });

    it('leaves an upper-case term with a description index at two args', async function(){
        const calls = await run('XCHAIN', 'token', { tokenDescription: true });
        expect(tokenCount(calls).args).to.deep.equal(['XCHAIN%', 'XCHAIN%']);
        expect(tokenPage(calls).args).to.deep.equal(['XCHAIN%', 'XCHAIN%']);
    });

    it('escapes LIKE wildcards before folding', async function(){
        const calls = await run('xch_in', 'token', { tokenDescription: false });
        expect(tokenCount(calls).args).to.deep.equal(['xch\\_in%', 'XCH\\_IN%']);
    });
});

describe('Database#getSearch transaction and address terms', function(){
    afterEach(() => sinon.restore());

    it('binds a mixed-case hex term lower-cased for transactions, counts and rows alike', async function(){
        const calls = await run('ABCdef0123', 'transaction');
        expect(txCount(calls).args).to.deep.equal(['abcdef0123%']);
        expect(txPage(calls).args).to.deep.equal(['abcdef0123%']);
    });

    it('binds an address-shaped term exactly as typed', async function(){
        const term  = 'bc1qXyZ0Address9Mixed';
        const calls = await run(term, 'address');
        expect(addrCount(calls).args).to.deep.equal([term + '%']);
        expect(calls.find(c => !/COUNT\(\*\)/.test(c.query) && /index_addresses/.test(c.query)).args).to.deep.equal([term + '%']);
        // The same non-hex term leaves the transaction bind as typed too.
        expect(txCount(calls).args).to.deep.equal([term + '%']);
    });

    it('does not fold a base58 address that happens to be case-significant', async function(){
        const term  = '1BvBMSEYstWetqTFn5Au4m4GFg7xJaNVN2';
        const calls = await run(term, 'address');
        expect(addrCount(calls).args).to.deep.equal([term + '%']);
    });
});

describe('Database#getSearch statement count does not depend on the term case', function(){
    afterEach(() => sinon.restore());

    for(const type of ['token', 'transaction', 'address', 'broadcast', 'contract'])
        for(const tokenDescription of [false, true])
            it(`${type} typed search, tokenDescription=${tokenDescription}`, async function(){
                const lower = await run('xchain', type, { tokenDescription });
                const upper = await run('XCHAIN', type, { tokenDescription });
                expect(lower.length).to.equal(upper.length);
                expect(lower.length).to.be.greaterThan(0);
            });

    it('hex terms run the same statements in either case', async function(){
        const lower = await run('abcdef12', 'transaction');
        const upper = await run('ABCDEF12', 'transaction');
        expect(lower.length).to.equal(upper.length);
    });
});
