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
const DEFAULT_THEME_ID = 'xchain';
const THEME_FETCH_OPTIONS = Object.freeze({
  cache: 'no-cache',
  credentials: 'same-origin',
  mode: 'cors',
});
const DARK_QUERY = '(prefers-color-scheme: dark)';
const COLOR_PREFERENCES = new Set(['light', 'dark', 'system']);

let defaultPalette = null;
let activeMediaSubscription = null;

function configuredThemeSource(config) {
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

export function pickThemeSource({ search, indexIds, storedId, config }) {
  const requestedId = new URLSearchParams(search).get('theme');

  if (indexIds.has(requestedId)) {
    return { kind: 'id', id: requestedId, remember: true };
  }

  if (indexIds.has(storedId)) {
    return { kind: 'id', id: storedId, remember: false };
  }

  return configuredThemeSource(config);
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
  const response = await fetch(path, THEME_FETCH_OPTIONS);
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

function removeInlineThemeTokens(root) {
  const names = [];
  for (let index = 0; index < (root.style?.length ?? 0); index += 1) {
    names.push(root.style.item(index));
  }
  for (const name of names) {
    if (name?.startsWith('--xc-')) root.style.removeProperty(name);
  }
}

function disposeActiveMedia() {
  activeMediaSubscription?.dispose();
  activeMediaSubscription = null;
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

function applyLoadedTheme(theme, mode, env, source) {
  const apply = (nextMode) => {
    const result = applyThemeTokens(env.root, theme, nextMode, env.validate);
    if (!result.applied) warn(env.warn, 'Theme validation failed', result.errors);
    return result;
  };

  if (mode !== 'system') {
    return { ...apply(mode), source, dispose() {} };
  }

  const media = mediaSubscription(env.matchMedia, apply);
  activeMediaSubscription = media;
  const result = apply(media.mode);
  if (!result.applied) {
    media.dispose();
    if (activeMediaSubscription === media) activeMediaSubscription = null;
    return { ...result, source, dispose() {} };
  }

  return {
    ...result,
    source,
    dispose() {
      media.dispose();
      if (activeMediaSubscription === media) activeMediaSubscription = null;
    },
  };
}

function startThemeRequest(fetch, source) {
  const path = sourcePath(source);
  const result = fetchJson(fetch, path).then(
    (theme) => ({ theme, error: null }),
    (error) => ({ theme: null, error }),
  );
  return { path, result };
}

async function fetchTheme(source, env, request) {
  const path = sourcePath(source);
  const pending = request?.path === path ? request : startThemeRequest(env.fetch, source);
  const { theme, error } = await pending.result;
  if (error) warn(env.warn, `Theme ${path} could not be loaded`, error);
  return theme;
}

async function loadDefaultPalette(config, env) {
  const source = configuredThemeSource(config);
  if (!source) return null;

  const theme = await fetchTheme(source, env);
  if (!theme) return null;
  defaultPalette = { path: sourcePath(source), source, theme };
  return defaultPalette;
}

function cachedDefaultPalette(config) {
  const source = configuredThemeSource(config);
  if (!source || defaultPalette?.path !== sourcePath(source)) return null;
  return defaultPalette;
}

function applyDefaultPreference(value, config, env) {
  const cached = cachedDefaultPalette(config);
  if (cached) return applyLoadedTheme(cached.theme, value, env, cached.source);

  if (!configuredThemeSource(config)) {
    const applyMode = (mode) => {
      env.root.setAttribute('data-xc-theme', mode);
      return { applied: true, count: 0, dispose() {} };
    };
    if (value !== 'system') return applyMode(value);

    const media = mediaSubscription(env.matchMedia, applyMode);
    activeMediaSubscription = media;
    const result = applyMode(media.mode);
    return {
      ...result,
      dispose() {
        media.dispose();
        if (activeMediaSubscription === media) activeMediaSubscription = null;
      },
    };
  }

  return loadDefaultPalette(config, env).then((loaded) => (
    loaded
      ? applyLoadedTheme(loaded.theme, value, env, loaded.source)
      : { applied: false, dispose() {} }
  ));
}

export function applyColorPreference(value, config = {}, options = {}) {
  const env = runtime(options);
  disposeActiveMedia();
  if (!env.root || typeof env.fetch !== 'function') {
    warn(env.warn, 'Theme could not be loaded: browser runtime is unavailable');
    return { applied: false, dispose() {} };
  }

  removeInlineThemeTokens(env.root);
  if (COLOR_PREFERENCES.has(value)) {
    return applyDefaultPreference(value, config, env);
  }

  return loadIndex(env.fetch, env.warn).then(async (ids) => {
    if (!ids.has(value)) return { applied: false, dispose() {} };
    const source = { kind: 'id', id: value, remember: false };
    const theme = await fetchTheme(source, env);
    return theme
      ? applyLoadedTheme(theme, 'system', env, source)
      : { applied: false, source, dispose() {} };
  });
}

export function startThemeRequests(options = {}) {
  const env = runtime(options);
  if (typeof env.fetch !== 'function') return null;

  const source = { kind: 'id', id: DEFAULT_THEME_ID, remember: false };
  return {
    index: loadIndex(env.fetch, env.warn),
    theme: startThemeRequest(env.fetch, source),
  };
}

export async function loadTheme(config = {}, options = {}) {
  const env = runtime(options);
  disposeActiveMedia();
  if (typeof env.fetch !== 'function' || !env.root) {
    warn(env.warn, 'Theme could not be loaded: browser runtime is unavailable');
    return { applied: false, dispose() {} };
  }

  const ids = await (options.requests?.index ?? loadIndex(env.fetch, env.warn));
  const storedId = readStoredId(env.storage);
  const source = pickThemeSource({
    search: env.search,
    indexIds: ids,
    storedId,
    config,
  });
  if (!source) return { applied: false, dispose() {} };

  const theme = await fetchTheme(source, env, options.requests?.theme);
  if (!theme) return { applied: false, source, dispose() {} };

  const configuredSource = configuredThemeSource(config);
  if (configuredSource && sourcePath(source) === sourcePath(configuredSource)) {
    defaultPalette = { path: sourcePath(source), source, theme };
  }

  const requestedId = new URLSearchParams(env.search).get('theme');
  const mode = !ids.has(requestedId) && COLOR_PREFERENCES.has(storedId)
    ? storedId
    : 'system';
  removeInlineThemeTokens(env.root);
  const result = applyLoadedTheme(theme, mode, env, source);
  if (result.applied && source.remember) rememberId(env.storage, source.id);
  return result;
}
