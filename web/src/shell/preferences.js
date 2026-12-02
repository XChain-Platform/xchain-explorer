// Copyright © 2025–2026 Dankest, LLC
// Based on XChain Platform by Dankest, LLC – https://dankest.llc
//
// SPDX-License-Identifier: AGPL-3.0-or-later
//
// This file is part of XChain Platform. Licensed under the GNU Affero
// General Public License v3.0 or later; see LICENSE.md. A commercial
// license (without AGPL source-disclosure terms) is available -
// contact legal@dankest.llc.

import {
  BadgeDollarSign,
  Clock3,
  Image,
  Languages,
  Layers3,
  Network,
  Palette,
  Rows3,
} from 'lucide-react';
import { useSyncExternalStore } from 'react';
import {
  PROTOCOL_FIAT_CODES,
  fiatCurrency,
} from '@xchain-wallet/core/shared/utils/fiatCurrencies.js';
import {
  NETWORK_COINS,
  NETWORK_LABELS,
  NETWORKS,
  baseOf,
} from '../api/networks.js';
import { THEME_STORAGE_KEY } from '../theme/loadTheme.js';
import { readNetwork, writeNetwork } from './networkMemory.js';

export const PREFERENCES_EVENT = 'xchain-explorer:preferences';

const option = (value, label) => ({ value, label });
const networkOptions = NETWORKS.map((value) => option(value, NETWORK_LABELS[value]));
const fiatOptions = PROTOCOL_FIAT_CODES.map((value) => (
  option(value, fiatCurrency(value)?.name ?? value)
));

export const PREFERENCES = Object.freeze([
  {
    key: 'network',
    label: 'Network',
    line: 'Choose the network to explore.',
    icon: Network,
    options: networkOptions,
    fallback: 'mainnet',
  },
  {
    key: 'chain',
    label: 'Chains',
    line: 'Which coins the Explorer shows',
    icon: Layers3,
    options: [
      option('all', 'All chains'),
      option('BTC', 'Bitcoin'),
      option('DOGE', 'Dogecoin'),
      option('LTC', 'Litecoin'),
    ],
    fallback: 'all',
  },
  {
    key: 'theme',
    label: 'Theme',
    line: 'Choose how the explorer looks.',
    icon: Palette,
    options: [
      option('system', 'System'),
      option('light', 'Light'),
      option('dark', 'Dark'),
      option('high-contrast', 'High contrast'),
    ],
    fallback: 'system',
  },
  {
    key: 'language',
    label: 'Language',
    line: 'Choose your display language.',
    icon: Languages,
    options: [
      option('en', 'English'),
      option('zh-CN', '简体中文'),
      option('es', 'Español'),
      option('ja', '日本語'),
      option('ko', '한국어'),
      option('pt-BR', 'Português (Brasil)'),
      option('ru', 'Русский'),
      option('ar', 'العربية'),
    ],
    fallback: 'en',
  },
  {
    key: 'fiat',
    label: 'Preferred fiat',
    line: 'Choose your preferred currency.',
    icon: BadgeDollarSign,
    options: fiatOptions,
    fallback: 'USD',
  },
  {
    key: 'time',
    label: 'Time',
    line: 'Choose how times are shown.',
    icon: Clock3,
    options: [
      option('relative', 'Relative, local time'),
      option('local', 'Exact, local time'),
      option('utc', 'Exact, UTC'),
    ],
    fallback: 'relative',
  },
  {
    key: 'media',
    label: 'Token media',
    line: 'Control when token media loads.',
    icon: Image,
    options: [
      option('click', 'Click to load'),
      option('always', 'Always'),
      option('never', 'Never'),
    ],
    fallback: 'click',
  },
  {
    key: 'rows',
    label: 'Rows per page',
    line: 'Choose how many rows appear per page.',
    icon: Rows3,
    options: [option(25, '25'), option(50, '50'), option(100, '100')],
    fallback: 25,
  },
]);

const preferencesByKey = new Map(PREFERENCES.map((preference) => [preference.key, preference]));

function defaultStorage() {
  try {
    return globalThis.localStorage ?? globalThis.window?.localStorage ?? null;
  } catch {
    return null;
  }
}

function storedValue(preference, storage) {
  if (preference.key === 'network') {
    return readNetwork(storage, NETWORKS);
  }

  const storageKey = preference.key === 'theme'
    ? THEME_STORAGE_KEY
    : `xchain-explorer.pref.${preference.key}`;
  try {
    return storage?.getItem(storageKey) ?? null;
  } catch {
    return null;
  }
}

function canonicalValue(preference, value) {
  return preference.options.find((candidate) => String(candidate.value) === String(value))?.value;
}

export function getPreference(key, storage = defaultStorage()) {
  const preference = preferencesByKey.get(key);
  if (!preference) return undefined;

  return canonicalValue(preference, storedValue(preference, storage)) ?? preference.fallback;
}

export function chainCoins(network, storage = defaultStorage()) {
  const coins = NETWORK_COINS[network] ?? [];
  const chain = getPreference('chain', storage);
  return chain === 'all' ? [...coins] : coins.filter((coin) => baseOf(coin) === chain);
}

export function preferredCoin(network, storage = defaultStorage()) {
  return chainCoins(network, storage)[0];
}

function dispatchPreference(key, value) {
  const view = globalThis.window;
  if (typeof view?.dispatchEvent !== 'function') return;

  const EventType = view.CustomEvent ?? globalThis.CustomEvent;
  if (typeof EventType === 'function') {
    view.dispatchEvent(new EventType(PREFERENCES_EVENT, { detail: { key, value } }));
  }
}

export function setPreference(key, value, storage = defaultStorage()) {
  const preference = preferencesByKey.get(key);
  const canonical = preference && canonicalValue(preference, value);
  if (!preference || canonical === undefined || !storage) return false;

  let written = false;
  if (key === 'network') {
    written = writeNetwork(storage, canonical, NETWORKS);
  } else {
    const storageKey = key === 'theme' ? THEME_STORAGE_KEY : `xchain-explorer.pref.${key}`;
    try {
      storage.setItem(storageKey, String(canonical));
      written = true;
    } catch {
      written = false;
    }
  }

  if (written) dispatchPreference(key, canonical);
  return written;
}

function subscribe(listener) {
  const view = globalThis.window;
  view?.addEventListener?.(PREFERENCES_EVENT, listener);
  return () => view?.removeEventListener?.(PREFERENCES_EVENT, listener);
}

export function usePreference(key) {
  return useSyncExternalStore(
    subscribe,
    () => getPreference(key),
    () => preferencesByKey.get(key)?.fallback,
  );
}
