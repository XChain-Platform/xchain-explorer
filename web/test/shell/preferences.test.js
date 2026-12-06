// Copyright © 2025–2026 Dankest, LLC
// Based on XChain Platform by Dankest, LLC – https://dankest.llc
//
// SPDX-License-Identifier: AGPL-3.0-or-later
//
// This file is part of XChain Platform. Licensed under the GNU Affero
// General Public License v3.0 or later; see LICENSE.md. A commercial
// license (without AGPL source-disclosure terms) is available -
// contact legal@dankest.llc.

import { beforeEach, describe, expect, it, vi } from 'vitest';

import { PROTOCOL_FIAT_CODES } from '@xchain-wallet/core/shared/utils/fiatCurrencies.js';
import {
  PREFERENCES,
  PREFERENCES_EVENT,
  chainCoins,
  getPreference,
  preferredCoin,
  setPreference,
} from '../../src/shell/preferences.js';
import { NETWORK_STORAGE_KEY } from '../../src/shell/networkMemory.js';
import { THEME_STORAGE_KEY } from '../../src/theme/loadTheme.js';

function memoryStorage(values = {}) {
  const data = new Map(Object.entries(values));
  return {
    getItem: vi.fn((key) => data.get(key) ?? null),
    setItem: vi.fn((key, value) => data.set(key, value)),
  };
}

function preference(key) {
  return PREFERENCES.find((entry) => entry.key === key);
}

beforeEach(() => {
  window.localStorage.clear();
});

describe('PREFERENCES', () => {
  it('keeps settings and their options in the operator order', () => {
    expect(PREFERENCES.map(({ key }) => key)).toEqual([
      'network',
      'chain',
      'theme',
      'language',
      'fiat',
      'time',
      'media',
      'rows',
    ]);
    expect(preference('network').options).toEqual([
      { value: 'mainnet', label: 'Mainnet' },
      { value: 'testnet', label: 'Testnet' },
      { value: 'regtest', label: 'Regtest' },
    ]);
    expect(preference('chain')).toMatchObject({
      label: 'Chains',
      line: 'Which coins the Explorer shows',
      options: [
        { value: 'all', label: 'All chains' },
        { value: 'BTC', label: 'Bitcoin' },
        { value: 'DOGE', label: 'Dogecoin' },
        { value: 'LTC', label: 'Litecoin' },
      ],
      fallback: 'all',
    });
    expect(preference('theme').options.map(({ value }) => value)).toEqual([
      'system', 'light', 'dark', 'high-contrast',
    ]);
    expect(preference('language').options.map(({ value }) => value)).toEqual([
      'en', 'zh-CN', 'es', 'ja', 'ko', 'pt-BR', 'ru', 'ar',
    ]);
    expect(preference('fiat').options.map(({ value }) => value)).toEqual(PROTOCOL_FIAT_CODES);
    expect(preference('fiat').options[0]).toEqual({ value: 'USD', label: 'US Dollar' });
    expect(preference('time').options.map(({ label }) => label)).toEqual([
      'Relative, local time', 'Exact, local time', 'Exact, UTC',
    ]);
    expect(preference('media').options.map(({ label }) => label)).toEqual([
      'Click to load', 'Always', 'Never',
    ]);
    expect(preference('rows').options.map(({ value }) => value)).toEqual([
      10, 20, 30, 40, 50, 60, 70, 80, 90, 100,
    ]);
    expect(PREFERENCES.map(({ fallback }) => fallback)).toEqual([
      'mainnet', 'all', 'system', 'en', 'USD', 'relative', 'click', 10,
    ]);
    expect(PREFERENCES.every(({ icon }) => icon)).toBe(true);
  });

  it('filters network coins by the preferred chain', () => {
    const dogecoin = memoryStorage({ 'xchain-explorer.pref.chain': 'DOGE' });

    expect(chainCoins('testnet', dogecoin)).toEqual(['TDOGE']);
    expect(preferredCoin('testnet', dogecoin)).toBe('TDOGE');
  });

  it('uses every network coin when no chain is stored', () => {
    const storage = memoryStorage();

    expect(chainCoins('testnet', storage)).toEqual(['TBTC', 'TDOGE', 'TLTC']);
    expect(preferredCoin('testnet', storage)).toBe('TBTC');
  });

  it('falls back when a stored value is unknown', () => {
    const storage = memoryStorage({ 'xchain-explorer.pref.rows': '500' });

    expect(getPreference('rows', storage)).toBe(100);
  });

  it('uses the network helper key, existing theme key, and preference keys', () => {
    const storage = memoryStorage();

    expect(setPreference('network', 'testnet', storage)).toBe(true);
    expect(setPreference('chain', 'LTC', storage)).toBe(true);
    expect(setPreference('theme', 'dark', storage)).toBe(true);
    expect(setPreference('language', 'ja', storage)).toBe(true);
    expect(setPreference('fiat', 'EUR', storage)).toBe(true);
    expect(setPreference('time', 'utc', storage)).toBe(true);
    expect(setPreference('media', 'never', storage)).toBe(true);
    expect(setPreference('rows', 50, storage)).toBe(true);

    expect(storage.setItem.mock.calls).toEqual([
      [NETWORK_STORAGE_KEY, 'testnet'],
      ['xchain-explorer.pref.chain', 'LTC'],
      [THEME_STORAGE_KEY, 'dark'],
      ['xchain-explorer.pref.language', 'ja'],
      ['xchain-explorer.pref.fiat', 'EUR'],
      ['xchain-explorer.pref.time', 'utc'],
      ['xchain-explorer.pref.media', 'never'],
      ['xchain-explorer.pref.rows', '50'],
    ]);
    expect(getPreference('rows', storage)).toBe(50);
  });

  it('dispatches the preference event with the canonical value', () => {
    const storage = memoryStorage();
    const listener = vi.fn();
    window.addEventListener(PREFERENCES_EVENT, listener);

    expect(setPreference('rows', '100', storage)).toBe(true);

    expect(listener).toHaveBeenCalledOnce();
    expect(listener.mock.calls[0][0].detail).toEqual({ key: 'rows', value: 100 });
    window.removeEventListener(PREFERENCES_EVENT, listener);
  });
});
