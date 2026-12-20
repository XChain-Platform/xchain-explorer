/*********************************************************************
 * Copyright © 2025-2026 Dankest, LLC
 * SPDX-License-Identifier: AGPL-3.0-or-later
 ********************************************************************/

'use strict';

const assert = require('assert');
const fs = require('fs');
const path = require('path');
const { JSDOM } = require('jsdom');

const ROOT = path.resolve(__dirname, '..', '..', '..', '..', '..');
const HTML = fs.readFileSync(path.join(ROOT, 'src/content/html/anchor_rows.html'), 'utf8');
const JS = fs.readFileSync(path.join(ROOT, 'src/content/js/anchor_rows_render.js'), 'utf8');
const JQUERY = fs.readFileSync(path.join(ROOT, 'src/content/js/jquery.min.js'), 'utf8');

function render(){
    const dom = new JSDOM('<!doctype html><body>' + HTML.slice(0, HTML.indexOf('<script')) + '</body>',
        { runScripts: 'outside-only' });
    dom.window.eval(JQUERY);
    dom.window.formatLink = (href, text) => '<a href="' + href + '">' + text + '</a>';
    dom.window.eval(JS);
    dom.window.renderAnchorRowsPage({ batch: { network: 'regtest', row_root: 'ab'.repeat(32),
        row_count: 1, match_count: 1, batch_seq: 4, anchor_txid: 'cd'.repeat(32) },
        rows: [{ kind: 'matches', leaf_index: 0, row_json: '{"memo":"<img src=x onerror=alert(1)>"}' }] }, 'RDOGE', false);
    return dom.window.$;
}

describe('anchor rows page render', function(){
    it('shows root metadata and a proof link for each exact JSON row', function(){
        const $ = render();
        assert.match($('#anchor-rows-summary').text(), /Row Root/);
        assert.match($('#anchor-rows-body').text(), /<img src=x onerror=alert\(1\)>/);
        assert.strictEqual($('#anchor-rows-body img').length, 0);
        assert.strictEqual($('.anchor-row-proof').attr('href'),
            '/RDOGE/api/proof/anchor-row/regtest/' + 'ab'.repeat(32) + '/0');
    });
});
