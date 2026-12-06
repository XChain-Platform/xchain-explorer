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
 ********************************************************************/

'use strict';

const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const vm = require('node:vm');
const { JSDOM } = require('jsdom');

const { buildBaseline } = require('../../../../tools/theme-parity/capture-baseline.js');
const probeSchema = require('../../../../tools/theme-parity/parity-probe.js');

const PROBE_FILE = path.resolve(__dirname, '..', '..', '..', '..',
  'tools/theme-parity/parity-probe.js');
const PROBE_SRC = fs.readFileSync(PROBE_FILE, 'utf8');
const XCHAIN = 'http://localhost:18080/css/xchain.css';
const TOKENS = 'http://localhost:18080/themes/classic/tokens.css';
const MODE_CSS = `
  [data-bs-theme="light"] { --bs-primary-text-emphasis: #052c65; background-color: white; color: black; }
  [data-bs-theme="dark"] { --bs-primary-text-emphasis: #6ea8fe; background-color: black; color: white; }
`;

function declaration(props) {
  const names = Object.keys(props);
  const out = { length: names.length, getPropertyValue: (property) => props[property] || '' };
  names.forEach((name, index) => { out[index] = name; });
  return out;
}

const rule = (selectorText, props) => ({ selectorText, style: declaration(props), cssRules: [] });
const sheet = (href, rules) => ({ href, cssRules: rules });

function page(color) {
  const dom = new JSDOM(`<!doctype html><html><head><style>${MODE_CSS}</style></head>
    <body data-bs-theme="light"><button class="btn">Search</button></body></html>`, {
    url: 'http://localhost:18080/RDOGE', runScripts: 'outside-only',
  });
  const sheets = [
    sheet(XCHAIN, [rule('body', { color }), rule('.btn', { 'padding-top': '6px' })]),
    sheet(TOKENS, [rule('[data-bs-theme="dark"]', { '--xc-body-color': '#fff' })]),
  ];
  Object.defineProperty(dom.window.document, 'styleSheets', { get: () => sheets });
  dom.window.Element.prototype.computedStyleMap = function computedStyleMap() {
    const computed = dom.window.getComputedStyle(this);
    return { get: (property) => computed.getPropertyValue(property) };
  };
  vm.runInContext(PROBE_SRC, dom.getInternalVMContext(), { filename: PROBE_FILE });
  return dom.window;
}

function captureTwice(color) {
  const win = page(color);
  win.__XC.begin('before');
  const first = win.__XC('coin_home', 'before');
  win.__XC.begin('after');
  const second = win.__XC('coin_home', 'after');
  assert.ok(!first.invalid, JSON.stringify(first.invalid));
  assert.ok(!second.invalid, JSON.stringify(second.invalid));
  return { first, second, stored: JSON.parse(win.localStorage['__xcResult:before:coin_home']) };
}

function manifest() {
  const matched = 2;
  const keys = matched * probeSchema.properties.count + probeSchema.anchors.count - matched;
  const mode = (rendHash, rendered) => ({
    rule: { hash: '11111111', keys: 3 }, rend: { hash: rendHash, keys },
    anchors: `${matched}/${probeSchema.anchors.count}`, cssRules: 4, rendered,
  });
  const pageFixture = (url, sheets) => ({
    url, probe: probeSchema, runId: 'capture-run', capturedAt: 150, sheets,
    light: mode('22222222', 'white | black'), dark: mode('33333333', 'black | white'),
    coverage: { sheets: {
      '/css/xchain.css': { selectors: ['body', '.card'], matched: ['body'] },
    } },
  });
  return {
    phase: 'before', probe: probeSchema,
    run: { id: 'capture-run', startedAt: 100, exportedAt: 200 },
    pages: { home: pageFixture('/RDOGE', {
      '/css/xchain.css': 'aaaaaaaa', '/themes/classic/tokens.css': 'bbbbbbbb',
    }) },
  };
}

function build(capture) {
  return buildBaseline(capture, { date: '2026-12-06', venue: 'unit-test' });
}

describe('theme parity stylesheet identity', function () {
  it('keeps a sheet hash stable across captures and changes it when a declaration changes', function () {
    const original = captureTwice('black');
    const changed = captureTwice('navy');
    const firstHash = original.first.sheets['/css/xchain.css'];
    assert.match(firstHash, /^[0-9a-f]{8}$/);
    assert.equal(original.second.sheets['/css/xchain.css'], firstHash);
    assert.equal(original.stored.sheets['/css/xchain.css'], firstHash);
    assert.notEqual(changed.first.sheets['/css/xchain.css'], firstHash);
    assert.equal(changed.first.light.rule.hash, original.first.light.rule.hash);
    assert.equal(changed.first.light.rule.keys, original.first.light.rule.keys);
    assert.equal(changed.first.light.rend.hash, original.first.light.rend.hash);
    assert.equal(changed.first.light.rend.keys, original.first.light.rend.keys);
  });

  it('refuses when the light and dark passes see different sheet bytes', function () {
    const win = page('black');
    const xchain = win.document.styleSheets[0];
    const stableRules = xchain.cssRules;
    Object.defineProperty(xchain, 'cssRules', { get: () => {
      if (win.document.body.getAttribute('data-bs-theme') === 'dark')
        return [rule('body', { color: 'navy' }), stableRules[1]];
      return stableRules;
    } });
    win.__XC.begin('before');
    const result = win.__XC('coin_home', 'before');
    assert.match(result.invalid.join('\n'), /light and dark passes saw different stylesheet hashes/);
    assert.equal(win.localStorage.getItem('__xcResult:before:coin_home'), null);
  });

  it('refuses different bytes for the same sheet and names both pages', function () {
    const capture = manifest();
    capture.pages.other = JSON.parse(JSON.stringify(capture.pages.home));
    capture.pages.other.url = '/RDOGE/tx/1';
    capture.pages.other.sheets['/css/xchain.css'] = 'cccccccc';
    assert.throws(() => build(capture),
      /Stylesheet \/css\/xchain\.css .* page home .* page other/);
  });

  it('refuses pages with different theme sheet sets', function () {
    const capture = manifest();
    capture.pages.other = JSON.parse(JSON.stringify(capture.pages.home));
    capture.pages.other.url = '/RDOGE/tx/1';
    capture.pages.other.sheets['/themes/modern/tokens.css'] = 'dddddddd';
    assert.throws(() => build(capture), /Pages home and other have different theme stylesheet sets/);
  });

  it('writes the sorted common sheet map into the baseline', function () {
    assert.deepEqual(build(manifest()).sheets, {
      '/css/xchain.css': 'aaaaaaaa',
      '/themes/classic/tokens.css': 'bbbbbbbb',
    });
  });
});
