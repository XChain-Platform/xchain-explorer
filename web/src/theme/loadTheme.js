// Copyright © 2025–2026 Dankest, LLC
// Based on XChain Platform by Dankest, LLC – https://dankest.llc
//
// SPDX-License-Identifier: AGPL-3.0-or-later
//
// This file is part of XChain Platform. Licensed under the GNU Affero
// General Public License v3.0 or later; see LICENSE.md. A commercial
// license (without AGPL source-disclosure terms) is available -
// contact legal@dankest.llc.

import { validateTheme } from '#theme-format';

export const THEME_STORAGE_KEY = 'xchain-explorer.theme';
const DARK_QUERY = '(prefers-color-scheme: dark)';

export function pickThemeSource({ search, indexIds, storedId, config }) {
  const requestedId = new URLSearchParams(search).get('theme');

  if (indexIds.has(requestedId)) {
    return { kind: 'id', id: requestedId, remember: true };
  }

  if (indexIds.has(storedId)) {
    return { kind: 'id', id: storedId, remember: false };
  }

  const file = config?.theme?.file;
  if (typeof file === 'string' && /^\/(?!\/)/.test(file) && !file.includes(':')) {
    return { kind: 'file', path: file };
  }

  const defaultId = config?.theme?.default;
  if (typeof defaultId === 'string' && defaultId.length > 0) {
    return { kind: 'id', id: defaultId, remember: false };
  }

  return null;
}

export function colorMode(matchMedia) {
  if (typeof matchMedia !== 'function') {
    return 'light';
  }

  return matchMedia(DARK_QUERY).matches ? 'dark' : 'light';
}

export function applyThemeTokens(root, theme, mode, validate = validateTheme) {
  const validation = validate(theme);
  if (!validation.ok) {
    return { applied: false, errors: validation.errors };
  }

  const tokens = theme?.modes?.[mode]?.tokens;
  if (tokens === null || typeof tokens !== 'object' || Array.isArray(tokens)) {
    return { applied: false, errors: [`missing mode ${mode}`] };
  }

  let count = 0;
  for (const [name, value] of Object.entries(tokens)) {
    if (!name.startsWith('--xc-')) {
      continue;
    }

    root.style.setProperty(name, value);
    count += 1;
  }

  root.setAttribute('data-xc-theme', mode);
  return { applied: true, count };
}

function readStoredId(storage) {
  try {
    return storage?.getItem(THEME_STORAGE_KEY) ?? null;
  } catch {
    return null;
  }
}

function rememberId(storage, id) {
  try {
    storage?.setItem(THEME_STORAGE_KEY, id);
  } catch {
    return;
  }
}

function responseOk(response) {
  if (!response) return false;
  if (typeof response.status === 'number') {
    return response.status >= 200 && response.status < 300;
  }
  return response.ok !== false;
}

async function fetchJson(fetch, path) {
  const response = await fetch(path, { cache: 'no-cache' });
  if (!responseOk(response)) {
    throw new Error(`${path} returned ${response?.status ?? 'no response'}`);
  }
  return response.json();
}

function indexIds(index) {
  if (!Array.isArray(index)) throw new Error('themes/index.json must be an array');
  return new Set(index
    .map((entry) => entry?.id)
    .filter((id) => typeof id === 'string' && id.length > 0));
}

function sourcePath(source) {
  if (source.kind === 'file') return source.path;
  return `/themes/${encodeURIComponent(source.id)}.json`;
}

function runtime(options) {
  const view = options.window ?? globalThis.window;
  let storage = options.storage;
  try {
    storage ??= view?.localStorage;
  } catch {
    storage = null;
  }
  return {
    fetch: options.fetch ?? globalThis.fetch?.bind(globalThis),
    matchMedia: options.matchMedia ?? view?.matchMedia?.bind(view),
    root: options.root ?? options.document?.documentElement ?? globalThis.document?.documentElement,
    search: options.search ?? view?.location?.search ?? '',
    storage,
    validate: options.validate ?? validateTheme,
    warn: options.warn ?? globalThis.console?.warn?.bind(globalThis.console),
  };
}

function warn(warnFn, message, details) {
  if (typeof warnFn !== 'function') return;
  if (details === undefined) warnFn(message);
  else warnFn(message, details);
}

async function loadIndex(fetch, warnFn) {
  try {
    return indexIds(await fetchJson(fetch, '/themes/index.json'));
  } catch (error) {
    warn(warnFn, 'Theme index could not be loaded', error);
    return new Set();
  }
}

function mediaSubscription(matchMedia, apply) {
  if (typeof matchMedia !== 'function') return { mode: 'light', dispose() {} };
  const media = matchMedia(DARK_QUERY);
  const listener = (event) => apply(event.matches ? 'dark' : 'light');
  if (typeof media.addEventListener === 'function') media.addEventListener('change', listener);
  else media.addListener?.(listener);
  return {
    mode: media.matches ? 'dark' : 'light',
    dispose() {
      if (typeof media.removeEventListener === 'function') {
        media.removeEventListener('change', listener);
      } else {
        media.removeListener?.(listener);
      }
    },
  };
}

export async function loadTheme(config = {}, options = {}) {
  const env = runtime(options);
  if (typeof env.fetch !== 'function' || !env.root) {
    warn(env.warn, 'Theme could not be loaded: browser runtime is unavailable');
    return { applied: false, dispose() {} };
  }

  const ids = await loadIndex(env.fetch, env.warn);
  const source = pickThemeSource({
    search: env.search,
    indexIds: ids,
    storedId: readStoredId(env.storage),
    config,
  });
  if (!source) return { applied: false, dispose() {} };

  let theme;
  try {
    theme = await fetchJson(env.fetch, sourcePath(source));
  } catch (error) {
    warn(env.warn, `Theme ${sourcePath(source)} could not be loaded`, error);
    return { applied: false, source, dispose() {} };
  }

  let latest;
  const apply = (mode) => {
    latest = applyThemeTokens(env.root, theme, mode, env.validate);
    if (!latest.applied) warn(env.warn, 'Theme validation failed', latest.errors);
    return latest;
  };
  const media = mediaSubscription(env.matchMedia, apply);
  latest = apply(media.mode);
  if (!latest.applied) {
    media.dispose();
    return { ...latest, source, dispose() {} };
  }
  if (source.remember) rememberId(env.storage, source.id);
  return { ...latest, source, dispose: media.dispose };
}
