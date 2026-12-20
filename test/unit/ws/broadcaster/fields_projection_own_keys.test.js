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
 ********************************************************************/

'use strict';

const { expect } = require('chai');
const Broadcaster = require('../../../../src/ws/broadcaster.js');

const project = (event, fields) => Broadcaster.prototype.applyFieldsProjection.call({}, event, fields);

function event(data) {
    return { type: 'NEW_ACTION', chain: 'BTC', network: 'regtest', timestamp: 1, data };
}

describe('broadcaster fields projection', () => {

    it('copies only the payload\'s own keys when a subscriber names a prototype member', () => {
        const fields = new Set(['constructor', 'toString', 'hasOwnProperty', '__proto__', 'valueOf', 'action']);
        const out = project(event({ action: 'SEND', tick: 'TEST' }), fields);

        expect(Object.keys(out.data)).to.deep.equal(['action']);
        expect(Object.getPrototypeOf(out.data)).to.equal(Object.prototype);
        expect(out.data.action).to.equal('SEND');
    });

    it('keeps every requested own key and drops undefined ones as before', () => {
        const fields = new Set(['action', 'tick', 'amount', 'missing']);
        const out = project(event({ action: 'SEND', tick: 'TEST', amount: '1', missing: undefined, source: 'a' }), fields);

        expect(out.data).to.deep.equal({ action: 'SEND', tick: 'TEST', amount: '1' });
        expect(out).to.include({ type: 'NEW_ACTION', chain: 'BTC', network: 'regtest', timestamp: 1 });
    });
});
