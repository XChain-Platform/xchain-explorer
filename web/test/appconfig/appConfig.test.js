// Copyright © 2025–2026 Dankest, LLC
// Based on XChain Platform by Dankest, LLC – https://dankest.llc
//
// SPDX-License-Identifier: AGPL-3.0-or-later
//
// This file is part of XChain Platform. Licensed under the GNU Affero
// General Public License v3.0 or later; see LICENSE.md. A commercial
// license (without AGPL source-disclosure terms) is available -
// contact legal@dankest.llc.

import { describe, expect, it, vi } from 'vitest';

import {
  DEFAULT_CONFIG,
  loadConfig,
  normalizeConfig,
} from '../../src/appConfig.js';

const NETWORKS = ['mainnet', 'testnet', 'regtest'];

function response(body, status = 200) {
  return {
    status,
    async json() {
      return body;
    },
  };
}

describe('normalizeConfig', () => {
  it('keeps a full valid body in a new frozen config', () => {
    const json = {
      legacyBase: 'https://legacy.example/api',
      defaultNetwork: 'mainnet',
      theme: { default: 'midnight', file: '/themes/custom.json', ignored: true },
      ignored: true,
    };

    const config = normalizeConfig(json, NETWORKS);

    expect(config).toEqual({
      legacyBase: 'https://legacy.example/api',
      defaultNetwork: 'mainnet',
      theme: { default: 'midnight', file: '/themes/custom.json' },
    });
    expect(config).not.toBe(json);
    expect(Object.isFrozen(config)).toBe(true);
  });

  it('removes the trailing slash from the legacy base', () => {
    expect(normalizeConfig({
      legacyBase: 'https://explorer.xchain.io/',
    }, NETWORKS).legacyBase).toBe('https://explorer.xchain.io');
  });

  it.each([
    'http://x',
    'javascript:alert(1)',
    '/relative',
  ])('uses the default legacy base for %s', (legacyBase) => {
    expect(normalizeConfig({ legacyBase }, NETWORKS).legacyBase)
      .toBe(DEFAULT_CONFIG.legacyBase);
  });

  it('uses testnet when the requested network is unavailable', () => {
    expect(normalizeConfig({ defaultNetwork: 'devnet' }, NETWORKS).defaultNetwork)
      .toBe('testnet');
  });

  it('keeps only string theme fields', () => {
    expect(normalizeConfig({
      theme: { default: 'midnight', file: 42 },
    }, NETWORKS).theme).toEqual({ default: 'midnight' });
  });

  it('uses the defaults for an array body', () => {
    expect(normalizeConfig([], NETWORKS)).toEqual(DEFAULT_CONFIG);
  });
});

describe('loadConfig', () => {
  it('loads and normalizes a successful JSON response', async () => {
    const fetch = vi.fn(async () => response({
      legacyBase: 'https://legacy.example/',
      defaultNetwork: 'regtest',
      theme: { default: 'midnight' },
    }));

    await expect(loadConfig(fetch, NETWORKS)).resolves.toEqual({
      config: {
        legacyBase: 'https://legacy.example',
        defaultNetwork: 'regtest',
        theme: { default: 'midnight' },
      },
      error: null,
    });
    expect(fetch).toHaveBeenCalledOnce();
    expect(fetch).toHaveBeenCalledWith('/config.json', {
      cache: 'no-cache',
      credentials: 'same-origin',
      mode: 'cors',
    });
  });

  it('returns the defaults and status message for a 404 response', async () => {
    const fetch = vi.fn(async () => response(null, 404));

    await expect(loadConfig(fetch, NETWORKS)).resolves.toEqual({
      config: DEFAULT_CONFIG,
      error: 'config.json 404',
    });
    expect(fetch).toHaveBeenCalledOnce();
  });

  it('returns the defaults and a message when fetch rejects', async () => {
    const fetch = vi.fn(async () => {
      throw new Error('offline');
    });

    await expect(loadConfig(fetch, NETWORKS)).resolves.toEqual({
      config: DEFAULT_CONFIG,
      error: 'offline',
    });
    expect(fetch).toHaveBeenCalledOnce();
  });

  it('returns the defaults and a message for a non-JSON body', async () => {
    const fetch = vi.fn(async () => ({
      status: 200,
      async json() {
        throw new SyntaxError('not JSON');
      },
    }));

    await expect(loadConfig(fetch, NETWORKS)).resolves.toEqual({
      config: DEFAULT_CONFIG,
      error: 'not JSON',
    });
    expect(fetch).toHaveBeenCalledOnce();
  });
});
