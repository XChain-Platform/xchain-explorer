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
 * The explorer serves src/content/js/jquery.min.js to every page and builds
 * most of its DOM through .html() and .append(). jQuery before 3.5.0 wraps
 * markup that opens with <option> in a <select> before parsing it, so text a
 * sanitizer saw as inert style content re-parses as live elements. These
 * tests drive the shipped file in a DOM and pin the fixed behaviour.
 *********************************************************************/

'use strict';

const fs     = require('fs');
const path   = require('path');
const assert = require('node:assert/strict');
const { JSDOM } = require('jsdom');

const JS_DIR = path.resolve(__dirname, '..', '..', '..', '..', 'src', 'content', 'js');
const JQUERY = fs.readFileSync(path.join(JS_DIR, 'jquery.min.js'), 'utf8');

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

const PAYLOAD = '<option><style></option></select><img src="x" id="escaped"></style>';

// Load the shipped jQuery into a fresh document with one empty host element.
function page(){
    const dom = new JSDOM('<!DOCTYPE html><body><div id="host"></div></body>',
        { runScripts: 'outside-only' });
    dom.window.eval(JQUERY);
    return dom.window;
}

// Record every #escaped image any innerHTML write builds, attached or not. A
// browser loads an image (and fires its onerror) even in a detached parse
// container, so an element created there is already an executed payload.
function watchParsedImages(win){
    const seen = [];
    const desc = Object.getOwnPropertyDescriptor(win.Element.prototype, 'innerHTML');
    Object.defineProperty(win.Element.prototype, 'innerHTML', {
        configurable: true,
        get: desc.get,
        set: function(value){
            desc.set.call(this, value);
            seen.push(...this.querySelectorAll('img#escaped'));
        }
    });
    return seen;
}

describe('vendored jQuery markup handling', function(){

    it('ships a jQuery build at or above 3.5.0', function(){
        const banner = /jQuery v(\d+\.\d+\.\d+)/.exec(JQUERY.slice(0, 200));
        assert.ok(banner, 'jquery.min.js lost its upstream version banner');
        assert.ok(atLeast(banner[1], '3.5.0'), 'jquery.min.js is ' + banner[1]);
        assert.equal(page().jQuery.fn.jquery, banner[1]);
    });

    it('keeps an image inside style text when the markup opens with an option', function(){
        const win = page();
        const seen = watchParsedImages(win);
        win.jQuery('#host').html(PAYLOAD);
        assert.equal(seen.length, 0, 'the parser built a live image from style text');
        assert.equal(win.document.querySelectorAll('#host img').length, 0);
    });

    it('keeps an image inside style text when option markup is appended or wrapped', function(){
        const win = page();
        const seen = watchParsedImages(win);
        win.jQuery('#host').append(PAYLOAD);
        win.jQuery(PAYLOAD);
        assert.equal(seen.length, 0, 'the parser built a live image from style text');
    });

    it('still renders an option list into a select', function(){
        const win = page();
        const sel = win.jQuery('<select></select>').html('<option value="a">A</option><option value="b">B</option>');
        assert.deepEqual(Array.from(sel.find('option').map(function(){ return this.value; }).get()), ['a', 'b']);
        win.jQuery('#host').append(sel);
        assert.equal(win.jQuery('#host select option').length, 2);
    });
});
