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
 *********************************************************************/

'use strict';

const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const vm = require('node:vm');

const ROOT = path.resolve(__dirname, '..', '..', '..', '..');
const FORMATTERS_PATH = path.join(ROOT, 'src', 'content', 'js', 'formatters.js');
const PAYLOAD = '<img src=x onerror=alert(1)>';

function hostileValue() {
    return new Proxy({
        markup: PAYLOAD, memo: PAYLOAD, size: PAYLOAD, length: PAYLOAD,
        address: PAYLOAD, coin: 'RDOGE', network: 'regtest'
    }, {
        get(target, key) {
            if (key === Symbol.toPrimitive) return () => PAYLOAD;
            if (key === 'toString') return () => PAYLOAD;
            return Object.hasOwn(target, key) ? target[key] : PAYLOAD;
        }
    });
}

function makeSandbox(sinks) {
    let activeMember = null;
    const element = {};
    Object.defineProperty(element, 'srcdoc', {
        set(value) { sinks.push({ member: activeMember, sink: 'srcdoc', value }); }
    });
    const jquery = (value) => ({
        appendTo(target) { sinks.push({ member: activeMember, sink: 'appendTo', value, target }); return this; },
        html(content) { sinks.push({ member: activeMember, sink: 'html', value: content }); return this; },
        text() { return this; }
    });
    class InertDOMParser {
        parseFromString() { return { body: { textContent: '' } }; }
    }
    const sandbox = {
        module: { exports: {} }, exports: {}, $: jquery, jQuery: jquery,
        document: { getElementById: () => element, body: { appendChild() {} } },
        DOMParser: InertDOMParser, XC: { coin: 'DOGE', network: 'regtest', name: 'dogecoin' },
        console, require(specifier) {
            if (specifier === './browser_logger.js') return { error() {} };
            if (specifier === './network_coin.js') return { networkCoin: () => 'RDOGE' };
            return require(specifier);
        }
    };
    sandbox.$ = jquery;
    sandbox.setActiveMember = (name) => { activeMember = name; };
    return sandbox;
}

function loadRegistry(sourcePath, sinks) {
    const sandbox = makeSandbox(sinks);
    const initial = new Set(Object.keys(sandbox));
    vm.createContext(sandbox);
    new vm.Script(fs.readFileSync(sourcePath, 'utf8'), { filename: FORMATTERS_PATH }).runInContext(sandbox);
    const entries = [];
    for (const [name, value] of Object.entries(sandbox)) {
        if (!initial.has(name) && typeof value === 'function') entries.push([name, value]);
    }
    for (const [name, value] of Object.entries(sandbox.module.exports || {})) {
        if (typeof value === 'function') entries.push([name, value]);
    }
    for (const [name, value] of Object.entries(sandbox.XCFormatters || {})) {
        if (typeof value === 'function') entries.push([`XCFormatters.${name}`, value]);
    }
    return { sandbox, entries };
}

describe('Pattern 9 formatter production registries', function () {
    it('drives every browser-global and exported formatter without reaching an HTML sink', function () {
        const sinks = [];
        const sourcePath = process.env.P9_FORMATTERS_SOURCE || FORMATTERS_PATH;
        const { sandbox, entries } = loadRegistry(sourcePath, sinks);
        assert.ok(entries.length >= 25, 'formatter registries are unexpectedly empty');
        const seen = new Set();
        for (const [name, fn] of entries) {
            if (seen.has(fn)) continue;
            seen.add(fn);
            sandbox.setActiveMember(name);
            try { Reflect.apply(fn, sandbox, Array(Math.max(fn.length, 1)).fill(hostileValue())); } catch (_) {}
        }
        assert.deepEqual(sinks, []);
    });
});
