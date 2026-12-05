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
 **********************************************************************
 *
 * The /explorer feeds deliver a real JS null for every column the indexer is
 * allowed to leave NULL. jQuery 1.x builds do not treat that as "no text":
 * .text(null) STRINGIFIES it, writing the literal four characters "null" into
 * the cell, and every build reads .text(undefined) as the getter. A BROADCAST
 * v3 carries no MESSAGE, so its Message column must read empty, never "null".
 *
 * This drives the shipped createdRow handler for real, against the shipped
 * jQuery, with a null in the nullable column, and asserts the cell comes out
 * empty. Nothing else in the suite executes that handler, so nothing else can
 * catch the class coming back.
 *********************************************************************/

'use strict';

const fs   = require('fs');
const path = require('path');
const { expect } = require('chai');
const { JSDOM } = require('jsdom');

const CONTENT = path.resolve(__dirname, '..', '..', '../../src/content');
// The shipped client source, from the shared helper: the cell-rendering
// helpers (isNull, escapeHtml, formatAmount, formatLink and friends) moved
// out of xchain.js into formatters.js in the component milestone, and this
// suite needs whichever of the two a given function landed in.
const CLIENT_SRC  = require('../../../helpers/content-source.js').clientSource();
const JQUERY  = path.join(CONTENT, 'js', 'jquery.min.js');

// One jsdom realm carrying the shipped jQuery and the shipped client. dataTable()
// is stubbed to capture the config object rather than render anything, which is
// the only way to reach createdRow: it is a closure inside loadDatatablesData.
function bootClient(){
    // A real origin is required: the client aliases localStorage at load time, and
    // jsdom refuses localStorage on the default opaque origin.
    const dom = new JSDOM('<!doctype html><html><body></body></html>', {
        runScripts: 'outside-only',
        url: 'https://xchain.test/RDOGE/broadcasts'
    });
    const win = dom.window;
    // numeral() is a vendored third-party lib the page loads separately; only the
    // .format() shape matters here.
    win.numeral = function(v){ return { format: function(){ return String(v); } }; };
    win.eval(fs.readFileSync(JQUERY, 'utf8'));
    // The client ends in a $(document).ready(...) that boots the whole page.
    // Neutralize it before the client is evaluated; this test is about one handler.
    win.jQuery.fn.ready = function(){ return this; };
    win.eval(CLIENT_SRC);
    const captured = {};
    win.jQuery.fn.dataTable = function(config){ captured.config = config; return this; };
    win.jQuery.fn.DataTable = win.jQuery.fn.dataTable;
    return { win, captured };
}

// Run the shipped createdRow for `action` over one feed row and return the
// rendered <td> text, cell by cell.
function renderRow(action, data, columns){
    const { win, captured } = bootClient();
    const $ = win.jQuery;
    win.loadDatatablesData('RDOGE', action, null, null);
    expect(captured.config, 'loadDatatablesData did not reach .dataTable()').to.be.an('object');
    expect(captured.config.createdRow, 'the captured datatable config carries no createdRow').to.be.a('function');
    const row = $('<tr>')[0];
    for(let i = 0; i < columns; i++)
        $(row).append($('<td>').text('PLACEHOLDER'));
    captured.config.createdRow.call(captured.config, row, data, 0);
    return $('td', row).map(function(){ return $(this).text(); }).get();
}

describe('list-page cells fed a null feed column', function () {

    // The title is pinned by the identity record and names the jQuery 1.x
    // behaviour; the shipped 3.x build writes .text(null) as empty, which this
    // asserts so a build swap that changes it again is seen here first.
    it('confirms the shipped jQuery stringifies .text(null)', function () {
        const { win } = bootClient();
        const $ = win.jQuery;
        expect($('<td>').text(null).text()).to.equal('');
    });

    // The hazard nullToBlank still guards on the shipped build: an absent value
    // is read as the getter, so a reused cell keeps its stale text.
    it('confirms the shipped jQuery reads .text(undefined) as the getter', function () {
        const { win } = bootClient();
        const $ = win.jQuery;
        const cell = $('<td>').text('stale');
        cell.text(undefined);
        expect(cell.text()).to.equal('stale');
    });

    it('renders an EMPTY Message cell for a BROADCAST that carries none', function () {
        // getBroadcasts feed shape: count, block_index, timestamp, source, message,
        // value, fee, status, action_index. broadcasts.message is a nullable column
        // and BROADCAST v3 never writes one.
        const cells = renderRow('broadcast', [1, 500, 1756200000, 'mwXyz', null, '0', '0', 1, 42], 8);
        expect(cells[4], 'the Message cell rendered the literal string "null"').to.equal('');
    });

    it('still renders a BROADCAST message that IS present', function () {
        const cells = renderRow('broadcast', [1, 500, 1756200000, 'mwXyz', 'hello world', '0', '0', 1, 42], 8);
        expect(cells[4]).to.equal('hello world');
    });

    // The same hazard on every other createdRow cell handed a raw nullable column.
    it('renders an EMPTY Memo cell for a LINK that carries none', function () {
        // getLinks: count, block, timestamp, source, coin1, coin1_index, coin2,
        // coin2_index, memo, status, action_index. memo arrives through a LEFT JOIN
        // on index_memos, so it is null whenever the LINK carried no memo.
        const cells = renderRow('link', [1, 500, 1756200000, 'mwXyz', 'RDOGE', 7, 'RBTC', 9, null, 1, 42], 8);
        expect(cells[6]).to.equal('');
    });

});

describe('list-page cells fed a null feed column', function () {

    it('renders an EMPTY Method cell for an EXECUTE that names none', function () {
        // getExecutions: count, block, timestamp, contract_index, caller, method_name,
        // gas_used, status, action_index. contract_executions.method_name is nullable.
        const cells = renderRow('execution', [1, 500, 1756200000, 12, 'mwXyz', null, 21000, 1, 42], 8);
        expect(cells[5]).to.equal('');
    });

    it('renders an EMPTY Response cell for an unresolved ATTEST', function () {
        // getAttestations feed, in the order XChainExplorer actually emits it:
        // count, block, timestamp, source, version, provider_id, request_id,
        // request_status, response_status, status, action_index, payload,
        // callback_params_json, fee_payer. Both status ENUMs are nullable with no
        // default, and the three columns AFTER action_index are why the row's
        // verdict and action index are read positionally rather than off the tail.
        const cells = renderRow('attestation',
            [1, 500, 1756200000, 'mwXyz', 0, 'http_get', 'ab'.repeat(32), null, null, 1, 42, null, null, 'mwFee'], 10);
        expect(cells[7]).to.equal('');
    });

    // The attester's HTTP result and the chain's verdict on the action are
    // different facts, and rendering only the first, under a heading a reader
    // uses to ask whether the action counted, shows a row the chain REJECTED
    // as `ok`.
    it('shows the chain verdict beside the attester result for a REJECTED ATTEST', function () {
        const cells = renderRow('attestation',
            [1, 500, 1756200000, 'mwXyz', 1, 'http_get', 'ab'.repeat(32), null, 'ok', 0, 42, null, null, 'mwFee'], 10);
        expect(cells[7], 'the Response cell should carry the attester result').to.equal('ok');
        expect(cells[8], 'the Action Status cell should carry the chain verdict').to.equal('invalid');
    });

    it('shows a valid verdict for an ATTEST the chain accepted', function () {
        const cells = renderRow('attestation',
            [1, 500, 1756200000, 'mwXyz', 1, 'http_get', 'ab'.repeat(32), null, 'ok', 1, 42, null, null, 'mwFee'], 10);
        expect(cells[7]).to.equal('ok');
        expect(cells[8]).to.equal('valid');
    });

    // .text(undefined) is read as the GETTER, so a short feed row silently keeps
    // whatever markup the cell already held. The helper closes that too.
    it('blanks a cell whose feed column is absent entirely', function () {
        const cells = renderRow('broadcast', [1, 500, 1756200000, 'mwXyz', undefined, '0', '0', 1, 42], 8);
        expect(cells[4], 'the Message cell kept its pre-existing content').to.equal('');
    });

});

// The same visible defect (the word "null" in a cell) reached by a DIFFERENT
// route, so the helper above cannot catch it: by the time the value arrives at
// .text() it is already the four-character string, formatted by formatAmount.
// Measured live on /RDOGE/issues, where Max Supply and Max Mint are both nullable
// and both read "null" on 8 rows each.
// A nastier variant of the same class. Here the absent value was not rendered as
// "null" but silently collapsed into the FALSY option of a two-way choice, so an
// ADDRESS v1 (controller bind/unbind, which carries none of the v0 preferences)
// displayed "Donate"/"False" as though it had set them. Plausible and wrong is
// worse than blank, because no reader can spot it.
describe('ADDRESS list row whose action carries no preferences', function () {

    it('shows a dash, not a fabricated default, when the fields are absent', function () {
        // getAddresses feed shape: count, block, timestamp, source, fee_preference,
        // require_memo, <view>, status, action_index. A v1 row nulls 4 and 5.
        const cells = renderRow('address', [1, 2869, 1756200000, 'mwXyz', null, null, '', 1, 1157], 7);
        expect(cells[4], 'Fee Preference invented a value').to.equal('-');
        expect(cells[5], 'Require Memo invented a value').to.equal('-');
    });

    it('still renders real v0 preferences', function () {
        const cells = renderRow('address', [1, 2840, 1756200000, 'mwXyz', '1', '1', '', 1, 1132], 7);
        expect(cells[4], 'fee_preference 1 is Destroy').to.equal('Destroy');
        expect(cells[5], 'require_memo 1 is True').to.equal('True');
    });

    // 0 is a REAL setting (Donate / False), not an absent one, and must not become a dash.
    it('treats an explicit zero as a real setting', function () {
        const cells = renderRow('address', [1, 2840, 1756200000, 'mwXyz', '0', '0', '', 1, 1133], 7);
        expect(cells[4], 'fee_preference 0 is Donate').to.equal('Donate');
        expect(cells[5], 'require_memo 0 is False').to.equal('False');
    });

});

describe('formatAmount fed an absent amount', function () {

    it('returns empty for null and undefined, not the word null', function () {
        const { win } = bootClient();
        expect(win.formatAmount(null), 'formatAmount(null)').to.equal('');
        expect(win.formatAmount(undefined), 'formatAmount(undefined)').to.equal('');
        expect(win.formatAmount(), 'formatAmount() with no argument').to.equal('');
    });

    // The guard must not touch real values. 0 is the one that matters: it is
    // falsy, it is a legitimate amount, and isNull(0) is false so it must survive.
    it('leaves real amounts alone, zero included', function () {
        const { win } = bootClient();
        expect(win.formatAmount(0), 'zero must still render').to.equal('0');
        expect(win.formatAmount('0'), 'string zero must still render').to.equal('0');
        expect(win.formatAmount(1000), 'thousands separator').to.equal('1,000');
        expect(win.formatAmount('1234567.89'), 'separators with decimals').to.equal('1,234,567.89');
        expect(win.formatAmount('0.00002000'), 'small decimal amount').to.equal('0.00002000');
    });

});

describe('REORG affected chain findings', function () {

    it('renders the parser reason instead of a dash for malformed affected_chains JSON', function () {
        const cells = renderRow('reorg', [1, 1756200000000, 500, 'ab'.repeat(32), '{bad json', 3, 'confirmed', 42], 7);
        expect(cells[4]).to.include('Invalid affected_chains:');
        expect(cells[4]).to.not.equal('-');
    });

    it('renders the entry number and reason for an invalid affected_chains item', function () {
        const cells = renderRow('reorg', [1, 1756200000000, 500, 'ab'.repeat(32), '["LTC",null]', 3, 'confirmed', 42], 7);
        expect(cells[4]).to.equal('LTC, entry 2: invalid chain name');
    });

    it('escapes a stored affected chain before rendering the item', function () {
        const chain = '<img src=x onerror=alert(1)>';
        const cells = renderRow('reorg', [1, 1756200000000, 500, 'ab'.repeat(32), JSON.stringify([chain]), 3, 'confirmed', 42], 7);
        expect(cells[4]).to.equal(chain);
    });
});
