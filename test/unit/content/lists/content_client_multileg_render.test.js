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
 * Three multi-leg defects found by driving RDOGE actions 1176, 1180 and 1183.
 *
 *   - A SEND carries a MEMO per leg. The legs table had no Memo column, so
 *     the memos appeared only inside the raw transaction data string.
 *   - A MINT carries a DESTINATION. The mints list had no Destination column
 *     and the feed did not return one, though the SQL selected it all along.
 *   - A multi-leg DESTROY came back in a sort order that CONTRADICTED the
 *     transaction: a burn written CAMPB then XCHAIN rendered XCHAIN first,
 *     because the leg query sorted by tick_id instead of leaving the legs in
 *     the order the indexer wrote them.
 *
 * The markup and the client are the SHIPPED files, so a renamed class or a
 * moved column fails here rather than silently rendering nothing again.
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
const ACTION  = path.join(CONTENT, 'html', 'action.html');
// mints.html is one of the 76 pages served by the shared list-page composition
// now (spec M2.3), so its markup comes from the composer rather than from disk.
const SOURCE  = require('../../../helpers/content-source.js');

function bootClient(url, markup){
    const dom = new JSDOM('<!doctype html><html><body>' + (markup || '') + '</body></html>', {
        runScripts: 'outside-only',
        url: url
    });
    const win = dom.window;
    win.numeral = function(v){ return { format: function(){ return String(v); } }; };
    win.eval(fs.readFileSync(JQUERY, 'utf8'));
    win.jQuery.fn.ready = function(){ return this; };
    win.eval(CLIENT_SRC);
    win.XC = win.XC || {};
    win.XC.coin = 'RDOGE';
    const captured = {};
    win.jQuery.fn.dataTable = function(config){ captured.config = config; return this; };
    win.jQuery.fn.DataTable = win.jQuery.fn.dataTable;
    // The static action tables initialise through the same vendored plugin.
    return { win, captured };
}

// Run the shipped createdRow for a list page over one feed row.
function renderedListRow(action, data, columns){
    const { win, captured } = bootClient('https://xchain.test/RDOGE/' + action + 's');
    const $ = win.jQuery;
    win.loadDatatablesData('RDOGE', action, null, null);
    expect(captured.config, 'loadDatatablesData did not reach .dataTable()').to.be.an('object');
    expect(captured.config.createdRow, 'the captured config carries no createdRow').to.be.a('function');
    const row = $('<tr>')[0];
    for(let i = 0; i < columns; i++)
        $(row).append($('<td>').text('PLACEHOLDER'));
    captured.config.createdRow.call(captured.config, row, data, 0);
    return { win, row };
}

function renderListRow(action, data, columns){
    const { win, row } = renderedListRow(action, data, columns);
    const $ = win.jQuery;
    return $('td', row).map(function(){ return $(this).text(); }).get();
}

// Action 1180 on RDOGE: three legs, two ticks, a distinct memo on each.
const LEGS_1180 = [
    { destination: 'moV6MFmHTNQF1cwoXiPjeEMbkSAKwBz9Li', tick: 'CAMPB',  amount: '2', memo: 'memo alpha',   status: 'valid' },
    { destination: 'mpTtWGjAy7TnxpsUw29weQr2gyfj3NkmTp', tick: 'XCHAIN', amount: '3', memo: 'memo bravo',   status: 'valid' },
    { destination: 'mrECHXeUhAJewbxSfkpv4GX4fgid74PUTJ', tick: 'CAMPB',  amount: '1', memo: 'memo charlie', status: 'valid' },
];

function renderSend(legs){
    const { win } = bootClient('https://xchain.test/RDOGE/action/1180',
                               fs.readFileSync(ACTION, 'utf8'));
    win.showSendDetails({ sends: legs });
    // Plain JS, not a nested jQuery .map(): that flattens a returned
    // array and would hand back one long list of characters.
    return win.jQuery('#datatable-send tbody tr').get().map(function(tr){
        return win.jQuery('td', tr).get().map(function(td){
            return win.jQuery(td).text().trim();
        });
    });
}

function renderAirdrop(payload){
    const { win } = bootClient('https://xchain.test/RDOGE/action/1176',
                               fs.readFileSync(ACTION, 'utf8'));
    win.showAirdropDetails(payload);
    return win.jQuery('#datatable-airdrop tbody tr').get().map(function(tr){
        return win.jQuery('td', tr).get().map(function(td){
            return win.jQuery(td).text().trim();
        });
    });
}

function renderSummary(action, details){
    const { win } = bootClient('https://xchain.test/RDOGE/actions');
    const html = win.getActionDetails(action, details);
    return win.jQuery('<div>').html(html).text().trim().replace(/\s+/g, ' ');
}

describe('multi-leg action summaries: declared totals', function(){

    it('renders a same-token SEND total instead of leg 0', function(){
        const text = renderSummary('SEND', {
            action_index: 1180, tick: 'CAMPB', amount: '2', destination: 'addrA',
            leg_count: 3, leg_total: '6', mixed_tokens: false
        });
        expect(text).to.contain('6 CAMPB to 3 recipients');
        expect(text).to.not.contain('2 CAMPB to');
    });

    it('never adds a mixed-token SEND', function(){
        const text = renderSummary('SEND', {
            action_index: 1180, tick: 'CAMPB', amount: '2', destination: 'addrA',
            leg_count: 3, mixed_tokens: true
        });
        expect(text).to.contain('Multiple tokens to 3 recipients');
        expect(text).to.not.contain('undefined');
    });

    it('never aggregates mixed-token amounts from a raw SEND payload', function(){
        const { win } = bootClient('https://xchain.test/RDOGE/actions');
        win.bcadd = function(){ throw new Error('mixed-token amounts must not be added'); };
        const html = win.getActionDetails('SEND', {
            sends: [
                { tick: 'CAMPB', amount: '2', destination: 'addrA' },
                { tick: 'XCHAIN', amount: '3', destination: 'addrB' }
            ]
        });
        const text = win.jQuery('<div>').html(html).text().trim().replace(/\s+/g, ' ');
        expect(text).to.contain('Multiple tokens to 2 recipients');
    });

    it('renders declared DESTROY and AIRDROP totals before their leg badges', function(){
        const destroy = renderSummary('DESTROY', {
            action_index: 1183, tick: 'CAMPB', amount: '2',
            leg_count: 2, leg_total: '5', mixed_tokens: false
        });
        const airdrop = renderSummary('AIRDROP', {
            action_index: 1176, tick: 'CAMPB', amount: '2', list_action_index: 1101,
            leg_count: 2, leg_total: '5', mixed_tokens: false
        });
        expect(destroy).to.contain('5 CAMPB across 2 legs');
        expect(airdrop).to.contain('5 CAMPB across 2 legs');
    });
});

describe('multi-leg actions: legs the page could not show', function(){

    describe('SEND per-leg memo', function(){

        it('renders each leg its own memo, in wire order', function(){
            const rows = renderSend(LEGS_1180);
            expect(rows.length).to.equal(3);
            expect(rows[0][4], 'leg 1 memo').to.equal('memo alpha');
            expect(rows[1][4], 'leg 2 memo').to.equal('memo bravo');
            expect(rows[2][4], 'leg 3 memo').to.equal('memo charlie');
        });

        it('keeps the leg fields beside the memo they belong to', function(){
            const rows = renderSend(LEGS_1180);
            expect(rows[1][1]).to.equal('mpTtWGjAy7TnxpsUw29weQr2gyfj3NkmTp');
            expect(rows[1][2]).to.equal('XCHAIN');
            expect(rows[1][3]).to.equal('3');
            expect(rows[1][5]).to.equal('valid');
        });

    });
});

describe('multi-leg actions: legs the page could not show', function(){

    describe('SEND per-leg memo', function(){

        it('renders an EMPTY memo cell for a leg that carries none, never the word null', function(){
            const rows = renderSend([
                { destination: 'moV6MFmHTNQF1cwoXiPjeEMbkSAKwBz9Li', tick: 'CAMPB', amount: '2', memo: null, status: 'valid' },
            ]);
            expect(rows[0][4]).to.equal('');
        });

        it('escapes a memo rather than letting it reach the DOM as markup', function(){
            const rows = renderSend([
                { destination: 'moV6MFmHTNQF1cwoXiPjeEMbkSAKwBz9Li', tick: 'CAMPB', amount: '2',
                  memo: '<img src=x onerror=1>', status: 'valid' },
            ]);
            expect(rows[0][4]).to.equal('<img src=x onerror=1>');
        });

        it('the shipped markup carries a Memo header for the cell to sit under', function(){
            const markup = fs.readFileSync(ACTION, 'utf8');
            const table  = markup.slice(markup.indexOf('id="datatable-send"'));
            const head   = table.slice(0, table.indexOf('</thead>'));
            expect(head).to.contain('>Memo<');
        });
    });
});

describe('multi-leg actions: legs the page could not show', function(){

    describe('MINT destination', function(){

        // getMints feed shape after the fix: count, block, timestamp, source,
        // tick, amount, destination, status, action_index. Action 1176.
        it('renders the destination address and keeps the view link last', function(){
            const cells = renderListRow('mint',
                [1, 2899, 1787859393, 'moV6MFmHTNQF1cwoXiPjeEMbkSAKwBz9Li', 'CAMPB', '100',
                 'mzM2jjgdBsFnLWKVScpLxqnJSuXUT6bY5a', 1, 1176], 8);
            expect(cells[4]).to.equal('CAMPB');
            expect(cells[5]).to.equal('100');
            expect(cells[6], 'the Destination cell').to.equal('mzM2jjgdBsFnLWKVScpLxqnJSuXUT6bY5a');
            expect(cells[7], 'the view link moved one column right').to.equal('view');
        });

        it('leaves the cell EMPTY for a mint with no destination, never the word null', function(){
            // MINT|0|XCHAIN|1000 carries no DESTINATION, so the LEFT JOIN is null.
            const cells = renderListRow('mint',
                [1, 2898, 1787859381, 'mzM2jjgdBsFnLWKVScpLxqnJSuXUT6bY5a', 'XCHAIN', '1000',
                 null, 1, 1175], 8);
            expect(cells[6]).to.equal('');
            expect(cells[7]).to.equal('view');
        });

        it('the shipped markup carries a Destination header and a matching colspan', function(){
            const markup = SOURCE.pageSource('mints.html');
            const headRow = markup.slice(markup.indexOf('<thead>'), markup.indexOf('</thead>'));
            expect(headRow).to.contain('>Destination<');
            // [\s>] so the opening <thead> tag is not counted as a column
            const headers = (headRow.match(/<th[\s>]/g) || []).length;
            expect(headers, 'the mints table columns').to.equal(8);
            expect(markup, 'the loading row must span every column')
                .to.contain('colspan="' + headers + '"');
        });
    });

    describe('capped SEND rows', function(){
        it('keeps the destination cell to one linked line', function(){
            const destination = 'moV6MFmHTNQF1cwoXiPjeEMbkSAKwBz9Li';
            const { win, row } = renderedListRow('send',
                [1, 2900, 1787859400, 'source', 'CAMPB', '2', destination, 1, 1180], 8);
            const cell = win.jQuery('td', row).eq(6);

            expect(cell.text()).to.equal(destination);
            expect(cell.find('a')).to.have.lengthOf(1);
            expect(cell.find('div')).to.have.lengthOf(0);
            expect(cell.text()).to.not.match(/more legs/i);
        });
    });
});

describe('multi-leg actions: legs the page could not show', function(){

    describe('DESTROY leg order', function(){

        it('the leg query sorts on the recorded wire position and never on a value column', function(){
            const { destroyLegsQuery } = require('../../../../src/db/action_detail/tokens_sql.js');
            const ordered = destroyLegsQuery(true).replace(/\s+/g, ' ');
            expect(ordered).to.contain('FROM destroys d1');
            expect(ordered.split(/ORDER BY/i).slice(1).join(','), 'a value sort contradicts the transaction')
                .to.match(/^\s*d1\.leg_ordinal ASC\s*$/);
            expect(destroyLegsQuery(false), 'a replica without the column takes no sort')
                .to.not.match(/ORDER\s+BY/i);
        });

        it('renders the legs in the order the query returned them', function(){
            const { win } = bootClient('https://xchain.test/RDOGE/action/1183',
                                       fs.readFileSync(ACTION, 'utf8'));
            // tx_data DESTROY|2|CAMPB|2|burn alpha|XCHAIN|3|burn bravo
            win.showDestroyDetails({ destroys: [
                { tick: 'CAMPB',  amount: '2', memo: 'burn alpha', status: 'valid' },
                { tick: 'XCHAIN', amount: '3', memo: 'burn bravo', status: 'valid' },
            ]});
            const ticks = win.jQuery('#datatable-destroy tbody tr').map(function(){
                return win.jQuery('td', this).eq(1).text().trim();
            }).get();
            expect(ticks).to.deep.equal(['CAMPB', 'XCHAIN']);
        });
    });
});

// AIRDROP formats 1-3 pay several lists in one action, and the indexer writes one
// `airdrops` row per leg under the same action_index, each with its own token,
// amount, memo and VALIDATION STATUS. The detail handler read a single row with
// LIMIT 1, so the page showed one arbitrary payout: a rejected leg sitting behind
// a valid one was invisible, which is the omission that matters here.
describe('multi-leg actions: legs the page could not show', function(){

    describe('AIRDROP legs', function(){

        it('collects every leg rather than one row', function(){
            const { AIRDROP } = require('../../../../src/action-detail/tokens.js');
            const { query2 } = AIRDROP.queries({ action_index: 1176 });
            expect(query2, 'no follow-up query means the extra legs are never read')
                .to.be.a('string');
            expect(query2).to.contain('airdrops');
            expect(query2, 'a LIMIT here reintroduces the single-leg read')
                .to.not.match(/LIMIT/i);
        });

        it('the leg query imposes no sort, so the legs keep the order they were written in', function(){
            const { AIRDROP } = require('../../../../src/action-detail/tokens.js');
            const { query2 } = AIRDROP.queries({ action_index: 1176 });
            expect(query2, 'a sort key here silently contradicts the transaction')
                .to.not.match(/ORDER\s+BY/i);
        });

        it('hands the legs to the payload under their own key', function(){
            const { AIRDROP } = require('../../../../src/action-detail/tokens.js');
            const data = {};
            AIRDROP.afterQuery2({}, data, [{ tick: 'CAMPB' }]);
            expect(data.airdrops).to.deep.equal([{ tick: 'CAMPB' }]);
        });

    });
});

describe('multi-leg actions: legs the page could not show', function(){

    describe('AIRDROP legs', function(){

        it('renders one row per payout, in wire order', function(){
            const rows = renderAirdrop({ airdrops: [
                { tick: 'CAMPB',  list_action_index: 1101, amount: '2', memo: 'drop alpha', status: 'valid' },
                { tick: 'XCHAIN', list_action_index: 1102, amount: '3', memo: 'drop bravo', status: 'invalid: BALANCE (insufficient)' },
            ]});
            expect(rows.length).to.equal(2);
            expect(rows.map(r => r[2])).to.deep.equal(['CAMPB', 'XCHAIN']);
        });

        it('shows a REJECTED leg its own status instead of hiding it behind a valid one', function(){
            const rows = renderAirdrop({ airdrops: [
                { tick: 'CAMPB',  list_action_index: 1101, amount: '2', memo: 'drop alpha', status: 'valid' },
                { tick: 'XCHAIN', list_action_index: 1102, amount: '3', memo: 'drop bravo', status: 'invalid: BALANCE (insufficient)' },
            ]});
            expect(rows[1][5]).to.equal('invalid: BALANCE (insufficient)');
            expect(rows[0][5]).to.equal('valid');
        });

        it('keeps each leg beside its own list, amount and memo', function(){
            const rows = renderAirdrop({ airdrops: [
                { tick: 'CAMPB',  list_action_index: 1101, amount: '2', memo: 'drop alpha', status: 'valid' },
                { tick: 'XCHAIN', list_action_index: 1102, amount: '3', memo: 'drop bravo', status: 'valid' },
            ]});
            // The list index is printed through formatAmount, as the single-leg panel
            // printed it before the legs table replaced that panel.
            expect(rows[1][1]).to.equal('1,102');
            expect(rows[1][3]).to.equal('3');
            expect(rows[1][4]).to.equal('drop bravo');
        });

        it('renders the one leg a single-airdrop payload carries, from the header fields', function(){
            // Format 0 is one leg, and a payload without the array must still render it
            // rather than drawing an empty table.
            const rows = renderAirdrop({ tick: 'CAMPB', list_action_index: 1101,
                                         amount: '5', memo: null, status: 'valid' });
            expect(rows.length).to.equal(1);
            expect(rows[0][2]).to.equal('CAMPB');
            expect(rows[0][4], 'an absent memo is an empty cell, never the word null').to.equal('');
        });

        it('the shipped markup carries a Status column, so a dropped one fails here', function(){
            const markup = fs.readFileSync(ACTION, 'utf8');
            const start  = markup.indexOf('id="datatable-airdrop"');
            expect(start, 'the airdrop legs table is gone from action.html').to.be.above(-1);
            const head = markup.slice(start, markup.indexOf('</thead>', start));
            expect(head).to.contain('>Status<');
            expect(head).to.contain('>Memo<');
        });
    });
});
