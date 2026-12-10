// Copyright © 2025-2026 Dankest, LLC
// Based on XChain Platform by Dankest, LLC - https://dankest.llc
//
// SPDX-License-Identifier: AGPL-3.0-or-later
//
// This file is part of XChain Platform. Licensed under the GNU Affero
// General Public License v3.0 or later; see LICENSE.md. A commercial
// license (without AGPL source-disclosure terms) is available -
// contact legal@dankest.llc.

'use strict';

const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const vm = require('node:vm');
const { JSDOM } = require('jsdom');

const PROBE_FILE = path.resolve(__dirname, '..', '..', '..', '..', '..',
  'tools/theme-parity/parity-probe.js');
const PROBE_SRC = fs.readFileSync(PROBE_FILE, 'utf8');
const FIRST_PARTY = 'http://localhost:18080/css/xchain.css';
const STARTED_AT = 1700000000000;
const RUN_MAX_AGE_MS = 6 * 60 * 60 * 1000;
const MODE_CSS = `
  [data-bs-theme="light"] { --bs-primary-text-emphasis: #052c65; background-color: white; }
  [data-bs-theme="dark"] { --bs-primary-text-emphasis: #6ea8fe; background-color: black; }
`;

function sheet() {
  const style = { length: 1, 0: 'color', getPropertyValue: (name) => (name === 'color' ? 'red' : '') };
  return { href: FIRST_PARTY, cssRules: [{ selectorText: 'body', style, cssRules: [] }] };
}

function page({ now = STARTED_AT, stored = {}, begin = false } = {}) {
  const dom = new JSDOM(
    `<!doctype html><html><head><style>${MODE_CSS}</style></head>`
      + '<body data-bs-theme="dark"><div class="card">content</div></body></html>',
    { url: 'http://localhost:18080/RDOGE', runScripts: 'outside-only' },
  );
  const win = dom.window;
  let sheets = [sheet()];
  Object.defineProperty(win.document, 'styleSheets', { get: () => sheets, configurable: true });
  win.Element.prototype.computedStyleMap = function computedStyleMap() {
    const computed = win.getComputedStyle(this);
    return { get: (name) => computed.getPropertyValue(name) };
  };
  for (const [key, value] of Object.entries(stored)) win.localStorage[key] = value;
  win.Date.now = () => now;
  vm.runInContext(PROBE_SRC, dom.getInternalVMContext(), { filename: PROBE_FILE });
  if (begin) win.__XC.begin('before');
  return { win, rejectCaptures() { sheets = []; } };
}

const savedStorage = (win) => Object.fromEntries(
  Object.keys(win.localStorage).map((key) => [key, win.localStorage[key]]),
);

describe('theme parity probe run scope', () => {
  it('refuses a capture when the phase has not begun', () => {
    const { win } = page();
    const result = win.__XC('coin_home', 'before');

    assert.match(result.invalid.join(' '), /has no run/);
    assert.deepEqual(Object.keys(win.localStorage).filter((key) => key.startsWith('__xc')), []);
  });

  it('refuses capture and export when a carried run is too old', () => {
    const first = page({ begin: true });
    assert.equal(first.win.__XC('coin_home', 'before').invalid, undefined);
    const later = page({ now: STARTED_AT + RUN_MAX_AGE_MS + 1, stored: savedStorage(first.win) });

    assert.match(later.win.__XC('coin_home', 'before').invalid.join(' '), /expired/);
    assert.throws(() => later.win.__XC.export('before'), /expired/);
  });

  it('removes an older result after a rejected capture but preserves its snapshots', () => {
    const current = page({ begin: true });
    const { win } = current;
    assert.equal(win.__XC('coin_home', 'before').invalid, undefined);
    const ruleKey = '__xc:before:coin_home|light|rule';
    const rendKey = '__xc:before:coin_home|light|rend';
    const snapshots = [win.localStorage[ruleKey], win.localStorage[rendKey]];

    current.rejectCaptures();
    assert.ok(Array.isArray(win.__XC('coin_home', 'before').invalid));
    assert.equal(win.localStorage.getItem('__xcResult:before:coin_home'), null);
    assert.deepEqual([win.localStorage[ruleKey], win.localStorage[rendKey]], snapshots);
    assert.deepEqual(Object.keys(win.__XC.export('before').pages), []);
  });

  it('exports only results stamped with the current run id', () => {
    const { win } = page({ begin: true });
    win.__XC('current', 'before');
    win.__XC('foreign', 'before');
    const key = '__xcResult:before:foreign';
    const foreign = JSON.parse(win.localStorage[key]);
    foreign.runId = 'another-run';
    win.localStorage[key] = JSON.stringify(foreign);

    const manifest = win.__XC.export('before');
    assert.deepEqual(Object.keys(manifest.pages), ['current']);
    assert.equal(manifest.pages.current.runId, manifest.run.id);
    assert.equal(manifest.pages.current.capturedAt, STARTED_AT);
    assert.equal(manifest.run.startedAt, STARTED_AT);
    assert.equal(manifest.run.exportedAt, STARTED_AT);
  });
});
