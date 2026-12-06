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

import { beforeEach, describe, expect, it } from 'vitest';

import {
  HEADER_GAP_MIN_PX,
  headerGapPaths,
  measureHeaderGap,
} from '../e2e/headerGap.mjs';

function setBox(element, box) {
  element.getBoundingClientRect = () => ({
    bottom: box.top + box.height,
    ...box,
  });
}

beforeEach(() => {
  document.body.innerHTML = '';
});

describe('header gap paths', () => {
  it('keeps new parameter-free routes, then samples and unique extras in order', () => {
    const inventory = [
      { path: '/TBTC/blocks', status: 'new' },
      { path: '/TBTC/block/:height', status: 'new' },
      { path: '/TBTC/balances', status: 'legacy' },
      { path: '/TBTC/tokens', status: 'new' },
    ];

    expect(HEADER_GAP_MIN_PX).toBe(8);
    expect(headerGapPaths(inventory, [
      '/TBTC/address/1Example',
      '/TBTC/action/567',
      '/TBTC/transaction/abc123',
    ])).toEqual([
      '/TBTC/blocks',
      '/TBTC/tokens',
      '/TBTC/block/163708',
      '/TBTC/dispenser/39',
      '/TBTC/market/XCHAIN/BTC',
      '/TBTC/contract/563',
      '/TBTC/checkpoint/164616',
      '/TBTC/execution/1',
      '/TBTC/action/567',
      '/TBTC/token/XCHAIN',
      '/TBTC/address/1Example',
      '/TBTC/transaction/abc123',
    ]);
  });
});

describe('header gap measurement', () => {
  it('skips transparent and short elements and measures a bordered card', () => {
    document.body.innerHTML = `
      <header></header>
      <main>
        <div class="wrapper" style="background-color: transparent"></div>
        <div class="rule" style="border-top: 1px solid black"></div>
        <section class="card" style="border-top: 1px solid black"></section>
      </main>
    `;
    const [header, wrapper, rule, card] = document.querySelectorAll(
      'header, .wrapper, .rule, .card',
    );
    setBox(header, { top: 40, height: 60, width: 800 });
    setBox(wrapper, { top: 100, height: 30, width: 800 });
    setBox(rule, { top: 104, height: 6, width: 800 });
    setBox(card, { top: 108, height: 40, width: 600 });

    expect(measureHeaderGap()).toEqual({ gap: 8, selector: 'section.card' });
  });

  it('measures an h1 flush against the header', () => {
    document.body.innerHTML = '<header></header><main><h1>Blocks</h1></main>';
    const header = document.querySelector('header');
    const heading = document.querySelector('h1');
    setBox(header, { top: 20, height: 80, width: 800 });
    setBox(heading, { top: 100, height: 48, width: 500 });

    expect(measureHeaderGap()).toEqual({ gap: 0, selector: 'h1' });
  });

  it('returns nulls when main is missing', () => {
    document.body.innerHTML = '<header></header>';

    expect(measureHeaderGap()).toEqual({ gap: null, selector: null });
  });
});
