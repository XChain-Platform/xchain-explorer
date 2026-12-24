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

// A BET whose feed reference could not be stored carries the placeholder 0, which
// names no action, so the card shows a dash. Every other reference stays a link.

const fs = require('fs');
const path = require('path');
const assert = require('node:assert/strict');
const { JSDOM } = require('jsdom');
const { extractFn } = require('../../helpers/source_slice');

const CONTENT = path.resolve(__dirname, '..', '..', '..', 'src', 'content');
const read = (...parts) => fs.readFileSync(path.join(CONTENT, ...parts), 'utf8');
const SCRIPT = read('js', 'xchain', 'detail', 'detail_bet_stake.js');
const JQUERY = read('js', 'jquery.min.js');
const ACTION_HTML = read('html', 'action.html');
const CELLS = {
    bet: '.bet-feed-ref',
    cancel: '.bet-action-feed-ref',
    resolve: '.bet-action-feed-ref',
    edit: '.bet-edit-feed-ref'
};

function feedCell(kind, feedRef){
    const start = ACTION_HTML.indexOf('<div class="d-none" id="info-bet">');
    const end = ACTION_HTML.indexOf('id="info-bet-expire"', start);
    const dom = new JSDOM('<!doctype html><body>' + ACTION_HTML.slice(start, end) + '</body>', { runScripts: 'outside-only' });
    const win = dom.window;
    win.eval(JQUERY);
    win.XC = { coin: 'BTC' };
    win.eval(`
        function isNull(value){ return value === null || value === undefined || value === ''; }
        function formatLink(href, text){ return '<a href="' + href + '">' + text + '</a>'; }
        function formatIndexedLabel(value){ return String(value); }
        function formatAmount(value){ return String(value); }
    `);
    win.eval(extractFn(SCRIPT, 'detailBetStake_renderAction'));
    win.detailBetStake_renderAction({ bet_kind: kind, feed_ref: feedRef }, kind, String, () => 'primary');
    return win.$('#info-bet ' + CELLS[kind]);
}

describe('BET feed reference placeholder', function(){
    for(const kind of Object.keys(CELLS)){
        it('shows a dash with no link for placeholder 0 on a ' + kind + ' row', function(){
            for(const ref of [0, '0']){
                const cell = feedCell(kind, ref);
                assert.equal(cell.text().trim(), '-');
                assert.equal(cell.find('a').length, 0);
            }
        });

        it('keeps a real reference linked and unformatted on a ' + kind + ' row', function(){
            const cell = feedCell(kind, 12041);
            assert.equal(cell.text().trim(), '12041');
            assert.equal(cell.find('a').attr('href'), '/BTC/action/12041');
        });
    }
});
