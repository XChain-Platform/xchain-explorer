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

import { describe, expect, it } from 'vitest';

import {
  classifyRequest,
  templateMatches,
} from '../e2e/requestMatch.mjs';

const origin = 'https://explorer-beta.xchain.io';
const templates = {
  token: '/{COIN}/api/token/{QUERY}',
  network: '/{COIN}/api/network',
  actions: '/{COIN}/api/actions',
};
const exceptions = [
  '/icon/{BASE}/{network}/{tick}.png',
  '/relay',
];
const coins = new Set([
  'BTC',
  'TBTC',
  'BCH',
  'TBCH',
  'LTC',
  'TLTC',
  'DOGE',
  'TDOGE',
  'DASH',
]);
const isCoin = (value) => coins.has(value);

function classify(path) {
  return classifyRequest(path.startsWith('http') ? path : `${origin}${path}`, {
    origin,
    templates,
    exceptions,
    isCoin,
  });
}

describe('request matching', () => {
  it.each([
    ['/TBTC/api/token/XCHAIN', 'token'],
    ['/TBTC/api/actions?limit=1', 'actions'],
    ['/TBTC/api/token/..%2Fx', 'token'],
  ])('classifies %s as the %s API template', (path, name) => {
    expect(classify(path)).toEqual({ kind: 'api', name });
  });

  it.each([
    '/XBTC/api/network',
    '/TBTC/api/blocks',
    '/TBTC/api/token/A/B',
    '/icon/BTC/testnet',
  ])('classifies uncovered API-like path %s as unmatched', (path) => {
    expect(classify(path)).toEqual({ kind: 'unmatched' });
  });

  it.each([
    ['/icon/BTC/testnet/XCHAIN.png', '/icon/{BASE}/{network}/{tick}.png'],
    ['/relay?url=https%3A%2F%2Fx', '/relay'],
  ])('classifies %s as exception %s', (path, template) => {
    expect(classify(path)).toEqual({ kind: 'exception', template });
  });

  it.each([
    '/assets/index-abc.js',
    '/config.json',
    '/themes/index.json',
  ])('classifies %s as static', (path) => {
    expect(classify(path)).toEqual({ kind: 'static' });
  });

  it('classifies a different origin as external', () => {
    expect(classify('https://static.cloudflareinsights.com/beacon.min.js'))
      .toEqual({ kind: 'external' });
  });

  it('ignores a URL hash when matching a template', () => {
    expect(classify('/TBTC/api/network#transactions'))
      .toEqual({ kind: 'api', name: 'network' });
  });
});

describe('path template matching', () => {
  it('requires literal segments to match exactly', () => {
    expect(templateMatches('/{COIN}/api/network', '/TBTC/api/network', isCoin))
      .toBe(true);
    expect(templateMatches('/{COIN}/api/network', '/TBTC/API/network', isCoin))
      .toBe(false);
  });

  it('requires the coin placeholder to pass the coin test', () => {
    expect(templateMatches('/{COIN}/api/network', '/XBTC/api/network', isCoin))
      .toBe(false);
  });

  it('requires a generic placeholder to occupy one non-empty segment', () => {
    expect(templateMatches('/asset/{NAME}', '/asset/XCHAIN', isCoin)).toBe(true);
    expect(templateMatches('/asset/{NAME}', '/asset/', isCoin)).toBe(false);
    expect(templateMatches('/asset/{NAME}', '/asset/X/CHAIN', isCoin)).toBe(false);
  });

  it('matches a placeholder mixed with literal segment text', () => {
    expect(templateMatches('/{tick}.png', '/XCHAIN.png', isCoin)).toBe(true);
    expect(templateMatches('/{tick}.png', '/.png', isCoin)).toBe(false);
    expect(templateMatches('/{tick}.png', '/XCHAIN.svg', isCoin)).toBe(false);
  });
});
