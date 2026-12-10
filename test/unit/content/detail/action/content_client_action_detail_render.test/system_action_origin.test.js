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

const fs = require('fs');
const path = require('path');
const { expect } = require('chai');
const { JSDOM } = require('jsdom');

const content = path.resolve(__dirname, '..', '..', '..', '..', '../../src/content');
const actionPage = path.join(content, 'html', 'action.html');

function bootSystemAction(){
    const markup = fs.readFileSync(path.join(content, 'html', 'action.html'), 'utf8');
    const dom = new JSDOM('<!doctype html><html><body>' + markup + '</body></html>', {
        runScripts: 'outside-only',
        url: 'https://xchain.test/RDOGE/action/2201'
    });
    const win = dom.window;
    win.numeral = function(v){ return { format: function(){ return String(v); } }; };
    win.moment = function(){ return { utcOffset: function(){ return { format: function(){ return ''; } }; } }; };
    win.moment.unix = win.moment;
    win.eval(fs.readFileSync(path.join(content, 'js', 'jquery.min.js'), 'utf8'));
    win.jQuery.fn.ready = function(){ return this; };
    win.jQuery.fn.dataTable = function(){ return this; };
    win.jQuery.fn.dataTable.ext = { errMode: null };
    win.jQuery.fn.DataTable = win.jQuery.fn.dataTable;
    win.eval(require('../../../../../helpers/content-source.js').clientSource());
    win.XC = { coin: 'RDOGE' };
    return win;
}

function systemAction(){
    return {
        action: 'BET_EXPIRE', action_format: 0, action_index: '2201',
        source: null, status: 'valid', tx_index: null, tx_hash: null,
        block_index: '2933', timestamp: '1787864999', tx_data: null,
        protocol_generated: true
    };
}

function text(win, selector){
    return win.jQuery(selector).text().trim();
}

function registerOriginFields1() {
    it('classifies the raw page response before normalizing display values', function(){
        const win = bootSystemAction();
        win.setActionInfo(systemAction());
        win.showTransactionDetails();
        expect(win.XC.actionInfo.source).to.equal('');
        expect(text(win, '#action-status')).to.equal('valid');
        expect(text(win, '#source')).to.equal('Protocol-generated');
        expect(text(win, '#tx-hash')).to.equal('Not applicable, no source transaction');
        expect(text(win, '#tx-index')).to.equal('Not applicable, no source transaction');
        expect(text(win, '#tx-data')).to.equal('Not applicable, no source transaction');
    });

    it('wires the page loader through the raw-response classifier', function(){
        const source = fs.readFileSync(actionPage, 'utf8');
        expect(source).to.include('setActionInfo(o);');
        expect(source).to.not.include('XC.actionInfo = null2string(o);');
        expect(source).to.include('XC.actionNoSourceTx = false;');
    });

    it('clears the raw classification when an ordinary action is loaded next', function(){
        const win = bootSystemAction();
        win.setActionInfo(systemAction());
        const ordinary = Object.assign(systemAction(), {
            source: 'bc1qsource', status: 'valid', tx_index: '1121',
            tx_hash: 'abc123', tx_data: 'SEND|0|dest|XCHAIN|1',
            protocol_generated: false
        });
        win.setActionInfo(ordinary);
        win.showTransactionDetails();
        expect(win.XC.actionNoSourceTx).to.equal(false);
        expect(text(win, '#action-status')).to.equal('valid');
        expect(text(win, '#tx-data')).to.equal('SEND|0|dest|XCHAIN|1');
    });

    it('replaces all four ambiguous dashes with origin information', function(){
        const win = bootSystemAction();
        win.XC.actionInfo = systemAction();
        win.showTransactionDetails();
        expect(text(win, '#action-status')).to.equal('valid');
        expect(text(win, '#source')).to.equal('Protocol-generated');
        expect(text(win, '#tx-hash')).to.equal('Not applicable, no source transaction');
        expect(text(win, '#tx-index')).to.equal('Not applicable, no source transaction');
        expect(text(win, '#tx-data')).to.equal('Not applicable, no source transaction');
        expect(win.jQuery('#block a').attr('href')).to.equal('/RDOGE/block/2933');
    });

    it('does not relabel an ordinary action with a transaction', function(){
        const win = bootSystemAction();
        win.XC.actionInfo = systemAction();
        win.XC.actionInfo.tx_index = '1121';
        win.XC.actionInfo.status = 'valid';
        win.XC.actionInfo.protocol_generated = false;
        win.showTransactionDetails();
        expect(text(win, '#action-status')).to.equal('valid');
        expect(text(win, '#source')).to.equal('-');
        expect(text(win, '#tx-hash')).to.equal('-');
        expect(text(win, '#tx-data')).to.equal('-');
    });
}

function registerOriginFields2() {
    it('keeps the protocol-generated label whatever the origin fields hold', function(){
        const falseyNonNull = [undefined, '', 0, false];
        for(const field of ['status', 'source', 'tx_hash', 'tx_data']){
            for(const value of falseyNonNull){
                const win = bootSystemAction();
                win.XC.actionInfo = systemAction();
                win.XC.actionInfo[field] = value;
                win.showTransactionDetails();
                expect(text(win, '#source'), field + '=' + String(value)).to.equal('Protocol-generated');
            }
        }
    });

    it('keys on the server protocol_generated flag, not the transaction index', function(){
        const win = bootSystemAction();
        win.XC.actionInfo = systemAction();
        win.XC.actionInfo.tx_index = '1121';
        win.showTransactionDetails();
        expect(text(win, '#action-status')).to.equal('valid');
        expect(text(win, '#source')).to.equal('Protocol-generated');
        expect(text(win, '#tx-index')).to.equal('1,121');
    });

    it('requires the server protocol_generated flag and preserves a real source', function(){
        const win = bootSystemAction();
        const unflagged = Object.assign(systemAction(), { protocol_generated: undefined });
        win.setActionInfo(unflagged);
        win.showTransactionDetails();
        expect(text(win, '#source')).to.equal('-');

        win.setActionInfo(Object.assign(systemAction(), { source: 'bc1qevicted' }));
        win.showTransactionDetails();
        expect(text(win, '#source')).to.equal('bc1qevicted');
    });

    it('does not relabel a transaction page', function(){
        const win = bootSystemAction();
        win.XC.transactionInfo = {
            tx_index: '1121', tx_hash: 'abc123', source: null,
            block_index: '2930', timestamp: '1787864900', actions: []
        };
        win.showTransactionDetails();
        expect(text(win, '#source')).to.equal('-');
    });
}

describe('action page: null system-action origin fields', function(){
    registerOriginFields1();
    registerOriginFields2();
});
