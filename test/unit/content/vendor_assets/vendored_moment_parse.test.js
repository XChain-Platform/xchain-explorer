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
 * The explorer serves src/content/js/moment.min.js, and Livestamp hands the
 * text of every data-livestamp attribute to moment(). formatLivestamp copies a
 * pending row's unvalidated timestamp into that attribute, so the string parser
 * is reachable from wire text. Moment before 2.29.4 strips RFC 2822 comments
 * in quadratic time; these tests drive the shipped files and pin linear time.
 *********************************************************************/

'use strict';

const fs     = require('fs');
const path   = require('path');
const assert = require('node:assert/strict');
const { JSDOM } = require('jsdom');

const JS_DIR = path.resolve(__dirname, '..', '..', '..', '..', 'src', 'content', 'js');
const read   = (name) => fs.readFileSync(path.join(JS_DIR, name), 'utf8');
const MOMENT = read('moment.min.js');

// A quadratic comment strip needs seconds here; a linear parser needs a few ms.
const HOSTILE = '('.repeat(60000);
const CEILING_MS = 400;

// Compare two dotted versions numerically; true when have >= floor.
function atLeast(have, floor){
    const a = have.split('.').map(Number);
    const b = floor.split('.').map(Number);
    for(let i = 0; i < b.length; i++){
        if((a[i] || 0) !== b[i])
            return (a[i] || 0) > b[i];
    }
    return true;
}

const OPEN = [];

// Load jQuery, Moment and Livestamp the way template.html orders them.
function page(body){
    const dom = new JSDOM('<!DOCTYPE html><body>' + (body || '') + '</body>',
        { runScripts: 'outside-only' });
    const win = dom.window;
    OPEN.push(win);
    win.eval(read('jquery.min.js'));
    win.eval(MOMENT);
    win.moment.suppressDeprecationWarnings = true;
    win.eval(read('livestamp.min.js'));
    win.jQuery.livestamp.pause();
    return win;
}

function elapsedMs(fn){
    const start = process.hrtime.bigint();
    fn();
    return Number(process.hrtime.bigint() - start) / 1e6;
}

describe('vendored Moment string parsing', function(){

    // Livestamp's ready handler restarts its update loop, so close each window.
    afterEach(function(){
        OPEN.splice(0).forEach(function(win){ win.close(); });
    });

    it('ships a Moment build at or above 2.29.4', function(){
        const banner = /version : (\d+\.\d+\.\d+)/.exec(MOMENT.slice(0, 200));
        assert.ok(banner, 'moment.min.js lost its upstream version banner');
        assert.ok(atLeast(banner[1], '2.29.4'), 'moment.min.js is ' + banner[1]);
        assert.equal(page().moment.version, banner[1]);
    });

    it('rejects a long run of open parentheses in linear time', function(){
        const win = page();
        let parsed = null;
        const ms = elapsedMs(function(){ parsed = win.moment(HOSTILE); });
        assert.equal(parsed.isValid(), false);
        assert.ok(ms < CEILING_MS, 'moment() took ' + ms.toFixed(0) + ' ms');
    });

    it('lets Livestamp pass hostile attribute text without stalling the page', function(){
        const win = page('<span id="bad" data-livestamp="' + HOSTILE + '"></span>' +
            '<span id="good" data-livestamp="1700000000"></span>');
        const ms = elapsedMs(function(){ win.jQuery.livestamp.update(); });
        assert.ok(ms < CEILING_MS, 'livestamp update took ' + ms.toFixed(0) + ' ms');
        assert.match(win.document.getElementById('good').textContent, /ago$/);
        assert.equal(win.document.getElementById('bad').textContent, '');
    });

    it('prints unix timestamps the way detail pages render them', function(){
        const win = page();
        assert.equal(win.moment.unix(1700000000).utcOffset(0).format(), '2023-11-14T22:13:20Z');
        assert.equal(win.moment(1700000000000).utcOffset(0).format('YYYY-MM-DD HH:mm'), '2023-11-14 22:13');
    });
});
