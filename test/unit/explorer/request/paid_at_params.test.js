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
 * Query parameters of the dispensers paid at one address, over HTTP paths.
 *
 ********************************************************************/

'use strict';

const { expect } = require('chai');
const { makeExplorer, request } = require('../routes/explorer_routing.test/support/helpers.js');

const ADDRESS = '1BoatSLRHtKNngkdXEeobR76b53LETtpyT';
const LIST = '/BTC/api/dispensers';
const ACCEPTED = '/BTC/api/dispensers/accepted';

let explorer;

describe('parameters of the dispensers paid at an address', function(){
    beforeEach(() => { explorer = makeExplorer(); });

    async function refused(path, query, code){
        const { res, cfg } = await request(explorer, path, query);
        expect(res._status, JSON.stringify(query)).to.equal(400);
        const body = typeof res._body === 'string' ? JSON.parse(res._body) : res._body;
        expect(body.code, JSON.stringify(query)).to.equal(code);
        expect(cfg, 'no read').to.equal(null);
    }

    it('reads the lane of the address on both routes', async () => {
        const one = await request(explorer, LIST, { address: ADDRESS, open: '1', accepts: 'coin', order: 'oldest', limit: '100' });
        expect(one.cfg.data).to.include({ method: 'getDispensers', type: 'paid_at', search: ADDRESS });
        const two = await request(explorer, ACCEPTED, { address: ADDRESS });
        expect(two.cfg.data).to.include({ method: 'getDispensersAccepted', type: 'paid_at', search: ADDRESS });
    });

    it('leaves every request without the new parameters alone', async () => {
        for(const [path, query] of [[LIST, {}], [LIST, { page: '2', sortorder: 'asc', foo: 'x' }],
            [`${LIST}/${ADDRESS}/address`, { open: '1', sortorder: 'asc', limit: '100' }]]){
            const { cfg } = await request(explorer, path, query);
            expect(cfg.data.type).to.not.equal('paid_at');
            expect(cfg.data.query).to.deep.equal(query);
        }
    });

    it('answers 400 to a missing, malformed or repeated address', async () => {
        for(const address of [undefined, '', 'nonsense', [ADDRESS, ADDRESS], ADDRESS + "'"])
            await refused(ACCEPTED, address === undefined ? {} : { address }, 'INVALID_ADDRESS');
        await refused(LIST, { accepts: 'coin' }, 'INVALID_ADDRESS');
    });

    it('answers 400 to every odd value instead of ignoring it', async () => {
        const long = 'A'.repeat(251);
        for(const [code, queries] of Object.entries({
            INVALID_OPEN:    [{ open: '2' }, { open: '' }, { open: ['1', '1'] }],
            INVALID_ACCEPTS: [{ accepts: '' }, { accepts: ' ' }, { accepts: long }, { accepts: 'A\u0000' }, { accepts: '^5' }, { accepts: ['a', 'b'] }, { accepts: { a: 'b' } }],
            INVALID_SELLS:   [{ sells: '' }, { sells: long }, { sells: 'A\n' }, { sells: ['a'] }],
            INVALID_ORDER:   [{ order: '' }, { order: 'OLDEST' }, { order: 'size' }, { order: ['oldest'] }, { order: 'price', open: '1' },
                { order: 'left' }, { order: 'oldest', sortorder: 'asc' }, { order: 'newest', before: '5' }, { order: 'oldest', after: '5' }]
        })) for(const query of queries) await refused(LIST, { address: ADDRESS, ...query }, code);
    });

    it('answers 400 to the new parameters on the routes that do not take them', async () => {
        for(const query of [{ accepts: 'coin' }, { sells: 'A' }, { order: 'oldest' }, { address: ADDRESS }])
            await refused(`${LIST}/${ADDRESS}/address`, query, 'INVALID_PARAMETER');
        for(const query of [{ open: '1' }, { accepts: 'coin' }, { page: '2' }, { limit: '5' }])
            await refused(ACCEPTED, { address: ADDRESS, ...query }, 'INVALID_PARAMETER');
    });
});
