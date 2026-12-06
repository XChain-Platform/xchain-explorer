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

const CLIENT_SRC = require('../../../../helpers/content-source.js').clientSource();
const JQUERY_SRC = fs.readFileSync(path.resolve(
    __dirname, '..', '..', '..', '../../src/content/js/jquery.min.js'), 'utf8');

function bootPage() {
    const dom = new JSDOM('<!doctype html><body></body>', {
        runScripts: 'outside-only', url: 'https://xchain.test/BTC/action/1'
    });
    const win = dom.window;
    win.eval(JQUERY_SRC);
    win.jQuery.fn.ready = function(){ return this; };
    win.eval(CLIENT_SRC);
    win.XC = Object.assign(win.XC || {}, { coin: 'BTC' });
    win.networkCoin = function(coin){ return coin; };
    return win;
}

describe('LINK action summary escaping', function(){
    it('escapes both wire coin names before returning table markup', function(){
        const win = bootPage();
        const html = win.getActionDetails('LINK', {
            coin1: '<img src=x onerror="window.__xss=1">', coin1_action_index: 5,
            coin2: 'BTC"><script>window.__xss=2</script>', coin2_action_index: 7
        });
        const host = win.document.createElement('div');
        host.innerHTML = html;
        expect(host.querySelector('img')).to.equal(null);
        expect(host.querySelector('script')).to.equal(null);
        expect(host.textContent).to.contain('<img src=x onerror="window.__xss=1"> action 5');
        expect(host.textContent).to.contain('BTC"><script>window.__xss=2</script> action 7');
    });

    it('keeps ordinary coin labels and action links intact', function(){
        const win = bootPage();
        const host = win.document.createElement('div');
        host.innerHTML = win.getActionDetails('LINK', {
            coin1: 'BTC', coin1_action_index: 5, coin2: 'LTC', coin2_action_index: 7
        });
        expect(host.textContent).to.equal('BTC action 5 to LTC action 7');
        expect(Array.from(host.querySelectorAll('a')).map(a => a.getAttribute('href')))
            .to.deep.equal(['/BTC/action/5', '/LTC/action/7']);
    });
});
