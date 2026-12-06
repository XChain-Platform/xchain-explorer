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

const fs = require('fs');
const path = require('path');
const { expect } = require('chai');
const { JSDOM } = require('jsdom');
const { srcText } = require('../../../helpers/source_text');
const { extractFn } = require('../../../helpers/source_slice');

const ROOT = path.resolve(__dirname, '..', '..', '..', '..');
const CLIENT_SRC = srcText('src/content/js/xchain.js');
const FORMATTERS_SRC = fs.readFileSync(path.join(ROOT, 'src/content/js/formatters.js'), 'utf8');
const JQUERY = fs.readFileSync(path.join(ROOT, 'src/content/js/jquery.min.js'), 'utf8');

function boot(markup){
    const dom = new JSDOM('<!doctype html><body>' + markup + '</body>', {
        runScripts: 'outside-only', url: 'https://explorer.invalid/BTC/action/1'
    });
    dom.window.eval(JQUERY);
    dom.window.XC = { coin: 'BTC', chain: 'mainnet' };
    dom.window.eval(`
        function isNull(v){ return v === null || v === undefined || v === ''; }
        function formatHash(v){ return String(v); }
        function formatAmount(v){ return String(v); }
        function formatLink(href, text){ return '<a href="' + href + '">' + text + '</a>'; }
        function formatContractIdentity(){ return '-'; }
        function numeral(v){ return { format: function(){ return String(v); } }; }
        ${extractFn(FORMATTERS_SRC, 'escapeHtml')}
    `);
    return dom.window;
}

describe('client detail enum fields reaching HTML sinks', function () {
    it('renders SLASH capability and EXECUTE emissions as inert text', function () {
        const payload = '<img src=x onerror=alert(1)>';
        const slash = boot('<div id="info-slash"><span class="slash-capability"></span></div>');
        slash.eval(extractFn(CLIENT_SRC, 'showSlashDetails'));
        slash.showSlashDetails({ capability: payload });
        expect(slash.document.querySelector('#info-slash img')).to.equal(null);
        expect(slash.document.querySelector('.slash-capability').textContent).to.equal(payload);

        const execute = boot('<div id="info-execute"><div class="execute-emissions"></div></div><div id="execute-emissions-row"></div>');
        execute.eval(extractFn(CLIENT_SRC, 'showExecuteDetails'));
        execute.showExecuteDetails({ emissions: [{ action_index: null, emitted_action: payload }] });
        expect(execute.document.querySelector('#info-execute img')).to.equal(null);
        expect(execute.document.querySelector('.execute-emissions tbody td:nth-child(2)').textContent).to.equal(payload);
    });
});
