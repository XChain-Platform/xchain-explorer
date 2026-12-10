// Copyright © 2025–2026 Dankest, LLC
// Based on XChain Platform by Dankest, LLC – https://dankest.llc
//
// SPDX-License-Identifier: AGPL-3.0-or-later
//
// This file is part of XChain Platform. Licensed under the GNU Affero
// General Public License v3.0 or later; see LICENSE.md. A commercial
// license (without AGPL source-disclosure terms) is available -
// contact legal@dankest.llc.

// @vitest-environment node

import fs, { readFileSync } from 'node:fs';
import path from 'node:path';
import { afterEach, describe, expect, it, vi } from 'vitest';

import {
  applyColorPreference,
  loadTheme,
  startThemeRequests,
  THEME_STORAGE_KEY,
} from '../../src/theme/loadTheme.js';
import { copyThemeFiles } from '../../vite.config.mjs';

const webDir = path.resolve(process.cwd(), 'web');
const walletPin = JSON.parse(readFileSync(path.join(webDir, 'wallet-pin.json'), 'utf8')).commit;
const themesDir = path.join(webDir, '.wallet-kit', walletPin, 'themes');
const midnight = JSON.parse(readFileSync(path.join(themesDir, 'midnight.json'), 'utf8'));
const xchain = JSON.parse(readFileSync(path.join(themesDir, 'xchain.json'), 'utf8'));
const index = [
  { id: 'midnight', name: 'Midnight' },
  { id: 'xchain', name: 'XChain' },
];
const temporaryDirectories = [];
const FETCH_OPTIONS = {
  cache: 'no-cache',
  credentials: 'same-origin',
  mode: 'cors',
};

afterEach(() => {
  for (const directory of temporaryDirectories.splice(0)) {
    fs.rmSync(directory, { recursive: true, force: true });
  }
});

function response(body, status = 200) {
  return { status, async json() { return structuredClone(body); } };
}

function fetchThemes(extra = {}) {
  const bodies = {
    '/themes/index.json': index,
    '/themes/midnight.json': midnight,
    '/themes/xchain.json': xchain,
    ...extra,
  };
  return vi.fn(async (requestPath) => (
    Object.hasOwn(bodies, requestPath) ? response(bodies[requestPath]) : response({}, 404)
  ));
}

function rootRecorder() {
  const properties = new Map();
  return {
    attributes: new Map(),
    properties,
    style: {
      get length() { return properties.size; },
      item(index) { return [...properties.keys()][index] ?? ''; },
      removeProperty(name) { properties.delete(name); },
      setProperty(name, value) { properties.set(name, value); },
    },
    setAttribute(name, value) { this.attributes.set(name, value); },
  };
}

function mediaRecorder(initial = false) {
  const listeners = new Set();
  const media = {
    matches: initial,
    addEventListener(type, listener) { if (type === 'change') listeners.add(listener); },
    removeEventListener(type, listener) { if (type === 'change') listeners.delete(listener); },
  };
  return {
    matchMedia: vi.fn(() => media),
    switchTo(matches) {
      media.matches = matches;
      for (const listener of listeners) listener({ matches });
    },
  };
}

function storageRecorder(value = null) {
  return {
    value,
    getItem: vi.fn((key) => (key === THEME_STORAGE_KEY ? value : null)),
    setItem: vi.fn(function setItem(key, next) {
      if (key === THEME_STORAGE_KEY) this.value = next;
    }),
  };
}

function options(overrides = {}) {
  return {
    fetch: fetchThemes(),
    root: rootRecorder(),
    search: '',
    storage: storageRecorder(),
    matchMedia: mediaRecorder().matchMedia,
    warn: vi.fn(),
    ...overrides,
  };
}

describe('loadTheme', () => {
  it('applies the Midnight light background and remembers a query selection', async () => {
    const setup = options({ search: '?theme=midnight' });

    const result = await loadTheme({ theme: { default: 'xchain' } }, setup);

    expect(result.applied).toBe(true);
    expect(setup.root.properties.get('--xc-bg')).toBe('#F4F1FF');
    expect(setup.root.attributes.get('data-xc-theme')).toBe('light');
    expect(setup.storage.setItem).toHaveBeenCalledWith(THEME_STORAGE_KEY, 'midnight');
  });

  it('refuses a url value and leaves the kit defaults untouched', async () => {
    const unsafe = structuredClone(midnight);
    unsafe.modes.light.tokens['--xc-bg'] = 'url(https://example.test/a.png)';
    const setup = options({
      fetch: fetchThemes({ '/themes/midnight.json': unsafe }),
      search: '?theme=midnight',
    });

    const result = await loadTheme({}, setup);

    expect(result.applied).toBe(false);
    expect(setup.root.properties.size).toBe(0);
    expect(setup.root.attributes.size).toBe(0);
    expect(setup.warn).toHaveBeenCalledWith('Theme validation failed', expect.any(Array));
  });

  it('refuses a theme missing any required token', async () => {
    const incomplete = structuredClone(midnight);
    delete incomplete.modes.light.tokens['--xc-bg'];
    const setup = options({
      fetch: fetchThemes({ '/themes/midnight.json': incomplete }),
      search: '?theme=midnight',
    });

    const result = await loadTheme({}, setup);

    expect(result.applied).toBe(false);
    expect(result.errors).toContainEqual(expect.objectContaining({
      reason: 'missing required token --xc-bg',
    }));
    expect(setup.root.properties.size).toBe(0);
    expect(setup.root.attributes.size).toBe(0);
  });

  it('ignores a query id absent from the index', async () => {
    const fetch = fetchThemes();
    const setup = options({ fetch, search: '?theme=missing' });

    await loadTheme({ theme: { default: 'xchain' } }, setup);

    expect(fetch).toHaveBeenCalledWith('/themes/xchain.json', FETCH_OPTIONS);
    expect(fetch.mock.calls.some(([requestPath]) => requestPath.includes('missing'))).toBe(false);
    expect(setup.storage.setItem).not.toHaveBeenCalled();
  });

  it('loads the same-origin config theme file', async () => {
    const fetch = fetchThemes({ '/custom/theme.json': midnight });
    const setup = options({ fetch });

    await loadTheme({ theme: { file: '/custom/theme.json', default: 'xchain' } }, setup);

    expect(fetch).toHaveBeenCalledWith('/custom/theme.json', FETCH_OPTIONS);
    expect(setup.root.properties.get('--xc-bg')).toBe('#F4F1FF');
  });

  it('reapplies the active theme when the color scheme changes', async () => {
    const media = mediaRecorder();
    const setup = options({ matchMedia: media.matchMedia, search: '?theme=midnight' });
    const result = await loadTheme({}, setup);

    media.switchTo(true);

    expect(setup.root.properties.get('--xc-bg')).toBe('#080B18');
    expect(setup.root.attributes.get('data-xc-theme')).toBe('dark');
    result.dispose();
    media.switchTo(false);
    expect(setup.root.attributes.get('data-xc-theme')).toBe('dark');
  });

  it('uses a valid remembered theme when localStorage is available', async () => {
    const setup = options({ storage: storageRecorder('midnight') });

    await loadTheme({ theme: { file: '/custom/theme.json', default: 'xchain' } }, setup);

    expect(setup.root.properties.get('--xc-bg')).toBe('#F4F1FF');
    expect(setup.storage.setItem).not.toHaveBeenCalled();
  });

  it('fetches a configured fallback when the speculative default does not match', async () => {
    const fetch = fetchThemes();
    const setup = options({ fetch });
    const requests = startThemeRequests(setup);

    await loadTheme({ theme: { default: 'midnight' } }, { ...setup, requests });

    expect(fetch).toHaveBeenCalledWith('/themes/xchain.json', FETCH_OPTIONS);
    expect(fetch).toHaveBeenCalledWith('/themes/midnight.json', FETCH_OPTIONS);
    expect(fetch).toHaveBeenCalledTimes(3);
    expect(setup.root.properties.get('--xc-bg')).toBe('#F4F1FF');
  });

  it('applies Light immediately and stops following a dark media query', async () => {
    const media = mediaRecorder(true);
    const setup = options({ matchMedia: media.matchMedia });
    await loadTheme({ theme: { default: 'xchain' } }, setup);

    const result = applyColorPreference('light', { theme: { default: 'xchain' } }, setup);

    expect(result.applied).toBe(true);
    expect(setup.root.properties.get('--xc-bg')).toBe(xchain.modes.light.tokens['--xc-bg']);
    expect(setup.root.attributes.get('data-xc-theme')).toBe('light');
    media.switchTo(false);
    media.switchTo(true);
    expect(setup.root.properties.get('--xc-bg')).toBe(xchain.modes.light.tokens['--xc-bg']);
    expect(setup.root.attributes.get('data-xc-theme')).toBe('light');
  });

  it('uses light tokens at boot when Light is remembered under a dark media query', async () => {
    const media = mediaRecorder(true);
    const setup = options({
      matchMedia: media.matchMedia,
      storage: storageRecorder('light'),
    });

    await loadTheme({ theme: { default: 'xchain' } }, setup);

    expect(setup.root.properties.get('--xc-bg')).toBe(xchain.modes.light.tokens['--xc-bg']);
    expect(setup.root.attributes.get('data-xc-theme')).toBe('light');
    media.switchTo(true);
    expect(setup.root.attributes.get('data-xc-theme')).toBe('light');
  });

  it('removes palette-only tokens when moving from High contrast to Light', async () => {
    const highContrast = structuredClone(midnight);
    highContrast.modes.light.tokens['--xc-high-contrast-only'] = '#ffffff';
    highContrast.modes.dark.tokens['--xc-high-contrast-only'] = '#000000';
    const fetch = fetchThemes({
      '/themes/high-contrast.json': highContrast,
      '/themes/index.json': [...index, { id: 'high-contrast', name: 'High contrast' }],
    });
    const setup = options({ fetch, validate: () => ({ ok: true }) });
    await loadTheme({ theme: { default: 'xchain' } }, setup);
    await applyColorPreference('high-contrast', { theme: { default: 'xchain' } }, setup);
    expect(setup.root.properties.has('--xc-high-contrast-only')).toBe(true);

    const result = applyColorPreference('light', { theme: { default: 'xchain' } }, setup);

    expect(result.applied).toBe(true);
    expect(setup.root.properties.has('--xc-high-contrast-only')).toBe(false);
    expect(setup.root.properties.get('--xc-bg')).toBe(xchain.modes.light.tokens['--xc-bg']);
  });
});

describe('copyThemeFiles', () => {
  it('fails the build when a theme is missing a required token', () => {
    const scratchRoot = path.resolve(process.cwd(), 'tmp');
    fs.mkdirSync(scratchRoot, { recursive: true });
    const directory = fs.mkdtempSync(path.join(scratchRoot, 'xe18-theme-'));
    temporaryDirectories.push(directory);
    const srcDir = path.join(directory, 'source');
    const outDir = path.join(directory, 'output');
    fs.mkdirSync(srcDir);
    const incomplete = structuredClone(midnight);
    delete incomplete.modes.dark.tokens['--xc-bg'];
    fs.writeFileSync(path.join(srcDir, 'midnight.json'), JSON.stringify(incomplete));

    expect(() => copyThemeFiles({ srcDir, outDir }))
      .toThrow(/missing required token --xc-bg/);
    expect(fs.existsSync(outDir)).toBe(false);
  });
});
