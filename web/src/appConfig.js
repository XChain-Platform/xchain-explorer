// Copyright © 2025–2026 Dankest, LLC
// Based on XChain Platform by Dankest, LLC – https://dankest.llc
//
// SPDX-License-Identifier: AGPL-3.0-or-later
//
// This file is part of XChain Platform. Licensed under the GNU Affero
// General Public License v3.0 or later; see LICENSE.md. A commercial
// license (without AGPL source-disclosure terms) is available -
// contact legal@dankest.llc.

const DEFAULT_THEME = Object.freeze({});
const CONFIG_FETCH_OPTIONS = Object.freeze({
  cache: 'no-cache',
  credentials: 'same-origin',
  mode: 'cors',
});

export const DEFAULT_CONFIG = Object.freeze({
  legacyBase: 'https://explorer.xchain.io',
  defaultNetwork: 'testnet',
  theme: DEFAULT_THEME,
});

function isPlainObject(value) {
  if (value === null || typeof value !== 'object') {
    return false;
  }

  const prototype = Object.getPrototypeOf(value);
  return prototype === Object.prototype || prototype === null;
}

function normalizeLegacyBase(value) {
  if (typeof value !== 'string') {
    return DEFAULT_CONFIG.legacyBase;
  }

  try {
    const url = new URL(value);
    if (url.protocol === 'https:') {
      return url.href.replace(/\/+$/, '');
    }
  } catch {
    return DEFAULT_CONFIG.legacyBase;
  }

  return DEFAULT_CONFIG.legacyBase;
}

export function normalizeConfig(json, networks) {
  if (!isPlainObject(json)) {
    return Object.freeze({
      legacyBase: DEFAULT_CONFIG.legacyBase,
      defaultNetwork: DEFAULT_CONFIG.defaultNetwork,
      theme: Object.freeze({}),
    });
  }

  const theme = {};
  if (json.theme !== null && typeof json.theme === 'object' && !Array.isArray(json.theme)) {
    if (typeof json.theme.default === 'string') {
      theme.default = json.theme.default;
    }
    if (typeof json.theme.file === 'string') {
      theme.file = json.theme.file;
    }
  }

  return Object.freeze({
    legacyBase: normalizeLegacyBase(json.legacyBase),
    defaultNetwork: Array.isArray(networks) && networks.includes(json.defaultNetwork)
      ? json.defaultNetwork
      : DEFAULT_CONFIG.defaultNetwork,
    theme: Object.freeze(theme),
  });
}

function errorMessage(error) {
  const message = error instanceof Error ? error.message : String(error);
  return message || 'config.json error';
}

export async function loadConfig(fetch, networks) {
  try {
    const response = await fetch('/config.json', CONFIG_FETCH_OPTIONS);
    const isSuccess = typeof response?.status === 'number'
      ? response.status >= 200 && response.status < 300
      : response?.ok === true;

    if (!isSuccess) {
      return {
        config: DEFAULT_CONFIG,
        error: `config.json ${response?.status}`,
      };
    }

    const json = await response.json();
    return { config: normalizeConfig(json, networks), error: null };
  } catch (error) {
    return { config: DEFAULT_CONFIG, error: errorMessage(error) };
  }
}
