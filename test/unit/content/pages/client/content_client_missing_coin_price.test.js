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
 * A page with no USD coin price leaves the dollar value out; with one, its
 * markup is unchanged. The shipped renderers run here, not copies of them.
 *********************************************************************/

'use strict';

const fs = require('fs');
const { JSDOM } = require('jsdom');
const { expect } = require('chai');
const SOURCE = require('../../../../helpers/content-source.js');
const { extractFn, extractBlock } = require('../../../../helpers/source_slice');

const read = (dir, file) => fs.readFileSync(dir + '/' + file, 'utf8');
const ROWS_A  = read(SOURCE.JS_DIR, 'xchain/datatable/rows_actions_a.js');
const ROWS_B  = read(SOURCE.JS_DIR, 'xchain/datatable/rows_actions_b.js');
const NETWORK = read(SOURCE.JS_DIR, 'xchain/network_status.js');
const HOME    = read(SOURCE.HTML_DIR, 'coin_home.html');
const DEFAULT = /coin_price:\s*([^,]+),/.exec(read(SOURCE.JS_DIR, 'xchain.js'))[1];

function boot(){
    const win = new JSDOM('<!doctype html><table><tr id="row">' + '<td></td>'.repeat(6) + '</tr></table>',
        { runScripts: 'outside-only', url: 'https://xchain.test/BTC' }).window;
    win.eval(read(SOURCE.JS_DIR, 'jquery.min.js'));
    win.eval(read(SOURCE.JS_DIR, 'numeral.js'));
    win.eval(SOURCE.formatterSource());
    win.eval(`var XC = { coin: 'BTC', coin_price: ${DEFAULT} }, ls = { getItem: () => null, setItem: () => {} };
        function bcmul(a, b, decimals){ return (Number(a) * Number(b)).toFixed(decimals); }`);
    win.eval(ROWS_A + '\n' + ROWS_B + '\n' + extractFn(NETWORK, 'getCoinNetworkInfo'));
    return win;
}

function valueCell(win, type){
    win.eval(`xcDatatableRowHandlers.${type}({ row: document.getElementById('row'), coin: 'BTC',
        data: [1, 'NAME', '5', '10', '0.5'], fmtCoin: '0,0.00000000', fmtCurrency: '0,0.00' })`);
    return win.document.querySelectorAll('td')[4].innerHTML;
}

// Answer one network request with the given price object, as the page does.
function load(win, price){
    win.loadApiData = (coin, method, query, type, done) => done({ coin: { price } });
    win.eval('getCoinNetworkInfo(null, true)');
}

function feeUsd(win, usd){
    win.o = { coin: { price: usd === undefined ? {} : { usd } } };
    win.eval('var fee_usd = ' + extractBlock(HOME, 'function(fee, color)', 'coin_home.html'));
    return win.eval("fee_usd(1000, 'warning')");
}

describe('client: a missing USD coin price', function () {
    for(const type of ['balance', 'holder']){
        it('leaves the value badge out of a ' + type + ' row until a price is known', function () {
            const win = boot();
            expect(valueCell(win, type)).to.equal('0.50000000 BTC');
            load(win, { btc: '1.00000000', usd: '48000.00000000' });
            expect(valueCell(win, type)).to.equal(
                '0.50000000 BTC <span class="badge text-bg-info text-white">$24,000.00</span>');
            load(win, { btc: '1.00000000' });
            expect(valueCell(win, type)).to.equal('0.50000000 BTC');
        });
    }

    it('shows a dash for the dollar values of a traded token until a price is known', function () {
        const win = boot();
        const ids = ['price', 'floor', 'marketcap'].map(name => 'market-' + name + '-fiat');
        for(const id of ids) win.document.body.insertAdjacentHTML('beforeend', '<b id="' + id + '"></b>');
        win.eval('function bcformat(value, decimals){ return Number(value).toFixed(decimals); }');
        win.eval(read(SOURCE.JS_DIR, 'xchain/token_info.js'));
        const shown = () => {
            win.eval("tokenInfo_renderMarket({ info: { coin: 'BTC' }, market: { price: '0.5', floor: '0.25' }, supply: { current: '10' } })");
            return ids.map(id => win.document.getElementById(id).textContent);
        };
        expect(shown()).to.deep.equal(['-', '-', '-']);
        load(win, { btc: '1.00000000', usd: '100.00000000' });
        expect(shown()).to.deep.equal(['$50.00', '$25.00', '$500.00']);
    });

    it('leaves the dollar figure out of the home page fees', function () {
        const win = boot();
        expect(feeUsd(win)).to.equal('');
        expect(feeUsd(win, '48000.00000000')).to.equal(
            '<span class="fw-bold text-warning float-end"><i class="fa-solid fa-usd"></i>0.48</span>');
    });
});
