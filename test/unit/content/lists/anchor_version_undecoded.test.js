/*********************************************************************
 *
 * Copyright © 2025-2026 Dankest, LLC
 * Based on XChain Platform by Dankest, LLC - https://dankest.llc
 *
 * SPDX-License-Identifier: AGPL-3.0-or-later
 *
 * This file is part of XChain Platform. Licensed under the GNU Affero
 * General Public License v3.0 or later; see LICENSE.md. A commercial
 * license (without AGPL source-disclosure terms) is available -
 * contact legal@dankest.llc.
 *
 *********************************************************************/

'use strict';

// An ANCHOR refused for its version has payload columns the indexer read under the
// wrong layout. The summary and the anchor list must not print them as facts.

const fs = require('fs');
const path = require('path');
const { expect } = require('chai');
const proxyquire = require('proxyquire');
const { JSDOM } = require('jsdom');
const Utility = require('../../../../src/lib/utility.js');
const { createConfigInfoStub } = require('../../../fixtures/mock-config.js');
const { crossChainRows } = require('../../../../src/explorer/paging/feed_rows.js');

const Database = proxyquire('../../../../src/db/index.js', {
    './connection.js': proxyquire('../../../../src/db/connection.js', { mariadb: { createPool: () => ({}) } })
});
const configInfo = createConfigInfoStub();
const db = new Database({ configInfo, util: new Utility(configInfo) });

const CLIENT = require('../../../helpers/content-source.js').clientSource();
const JQUERY = fs.readFileSync(path.resolve(__dirname, '..', '..', '..', '..', 'src/content/js/jquery.min.js'), 'utf8');
const REFUSED = 'invalid: VERSION (unknown)';
const MISREAD = { action: 'ANCHOR', action_index: 77, version: 3, chain: 'TESTNET', network: '155000',
    anchored_block_index: 2, checkpoint_seq: 9, snapshot_block: 155000, match_count: 4,
    block_index: 10, timestamp: 1700000000 };

function client(){
    const dom = new JSDOM('<!doctype html><body><table><tbody><tr></tr></tbody></table></body>', {
        runScripts: 'outside-only', url: 'https://xchain.test/TDOGE/anchors'
    });
    const win = dom.window;
    win.numeral = (v) => ({ format: () => String(Number(v)) });
    win.eval(JQUERY);
    win.jQuery.fn.ready = function(){ return this; };
    win.eval(CLIENT);
    win.XC = Object.assign(win.XC || {}, { coin: 'TDOGE', network: 'testnet' });
    return win;
}

function summary(row){
    const { details } = db.projectActionSummary(row);
    return client().getActionDetails('ANCHOR', JSON.parse(JSON.stringify(details)));
}

function listCells(row){
    const accepted = row.status === 'valid' ? 1 : 0;
    const data = crossChainRows({ ...row }, { count_reverse: 1, status: accepted, method: 'getAnchors' });
    expect(data).to.have.length(11);
    expect(data.slice(-2)).to.deep.equal([accepted, 77]);
    const win = client();
    const tr = win.jQuery('tr').html('<td></td>'.repeat(10));
    win.xcDatatableCreateRow(tr[0], JSON.parse(JSON.stringify(data)), 0, 'TDOGE', 'anchor', '');
    return tr.find('td').toArray().slice(3, 9).map((td) => td.textContent);
}

describe('ANCHOR rows refused for their version', function(){
    it('summarize as an anchor whose version was not decoded', function(){
        expect(summary({ ...MISREAD, status: REFUSED })).to.equal('Anchor (version not decoded)');
    });

    it('leave every other anchor summary as it was', function(){
        expect(summary({ ...MISREAD, status: 'valid' })).to.equal('TESTNET 155000 checkpoint #9 at block 2');
        expect(summary({ ...MISREAD, status: 'invalid: NETWORK' })).to.contain('checkpoint');
        expect(db.projectActionSummary({ ...MISREAD, status: 'valid' }).details)
            .to.not.have.property('anchor_version_undecoded');
        expect(db.projectActionSummary({ action: 'SEND', status: REFUSED, tick: 'A' }).details)
            .to.not.have.property('anchor_version_undecoded');
    });

    it('list as v? with a dash in every payload cell', function(){
        expect(listCells({ ...MISREAD, status: REFUSED })).to.deep.equal(['-', '-', 'v?', '-', '-', '-']);
        expect(listCells({ ...MISREAD, version: 0, status: REFUSED })[2]).to.equal('v?');
    });

    it('leave every other anchor list row as it was', function(){
        expect(listCells({ ...MISREAD, status: 'valid' })).to.deep.equal(['TESTNET', '155000', 'v3', '9', '155000', '4']);
        expect(listCells({ ...MISREAD, status: 'invalid: NETWORK' })[2]).to.equal('v3');
    });
});
