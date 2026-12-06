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
 * formatLivestamp writes its timestamp into a data attribute that reaches
 * .html(). A pending row carries the timestamp as unvalidated wire text, so
 * the value must stay inside one quoted, escaped attribute.
 *********************************************************************/

'use strict';

const path   = require('path');
const assert = require('node:assert/strict');
const { JSDOM } = require('jsdom');

const F = require(path.resolve(__dirname, '..', '..', '..', '..', 'src', 'content', 'js', 'formatters.js'));

function parse(html){
    const dom = new JSDOM('<!DOCTYPE html><body></body>');
    const tpl = dom.window.document.createElement('template');
    tpl.innerHTML = html;
    return Array.from(tpl.content.querySelectorAll('*'));
}

describe('formatLivestamp attribute boundary', function(){
    it('keeps a hostile timestamp inside the data-livestamp attribute', function(){
        const hostile = '1 onmouseover=alert(1) x="><img src=x onerror=alert(2)>';
        const els = parse(F.formatLivestamp(hostile));
        assert.deepEqual(els.map((el) => el.tagName.toLowerCase()), ['span']);
        const attrs = Array.from(els[0].attributes).map((a) => a.name).sort();
        assert.deepEqual(attrs, ['class', 'data-livestamp']);
        assert.equal(els[0].getAttribute('data-livestamp'), hostile);
    });

    it('renders a numeric timestamp unchanged', function(){
        const els = parse(F.formatLivestamp(1700000000));
        assert.equal(els[0].getAttribute('data-livestamp'), '1700000000');
        assert.equal(els[0].className, 'nowrap');
    });
});
