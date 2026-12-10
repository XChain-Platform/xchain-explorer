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

import { readFileSync } from 'node:fs';
import { afterEach, describe, expect, it, vi } from 'vitest';

import { boot } from '../../src/main.jsx';

const BODIES = {
  '/config.json': {
    defaultNetwork: 'testnet',
    legacyBase: 'https://explorer.xchain.io',
    theme: { default: 'xchain' },
  },
  '/themes/index.json': [{ id: 'xchain', name: 'XChain' }],
  '/themes/xchain.json': {
    modes: {
      light: { tokens: { '--xc-bg': '#ffffff' } },
      dark: { tokens: { '--xc-bg': '#000000' } },
    },
  },
};

afterEach(() => vi.useRealTimers());

function response(body) {
  return { status: 200, async json() { return structuredClone(body); } };
}

function themeRoot() {
  return {
    style: { length: 0, setProperty: vi.fn() },
    setAttribute: vi.fn(),
  };
}

function bootOptions(overrides = {}) {
  return {
    createRoot: vi.fn(() => ({ render: vi.fn() })),
    fetch: vi.fn(async (path) => response(BODIES[path])),
    root: {},
    themeOptions: {
      root: themeRoot(),
      storage: null,
      validate: () => ({ ok: true }),
      warn: vi.fn(),
    },
    warn: vi.fn(),
    ...overrides,
  };
}

describe('boot', () => {
  it('starts all boot fetches before any resolves and completes in one latency interval', async () => {
    vi.useFakeTimers();
    const fetch = vi.fn(async (path) => {
      await new Promise((resolve) => setTimeout(resolve, 100));
      return response(BODIES[path]);
    });
    const render = vi.fn();
    const startedAt = Date.now();

    const booted = boot({
      createRoot: vi.fn(() => ({ render })),
      fetch,
      root: {},
      themeOptions: {
        root: themeRoot(),
        storage: null,
        validate: () => ({ ok: true }),
        warn: vi.fn(),
      },
      warn: vi.fn(),
    });

    expect(fetch.mock.calls.map(([path]) => path)).toEqual([
      '/config.json',
      '/themes/index.json',
      '/themes/xchain.json',
    ]);
    expect(render).not.toHaveBeenCalled();

    await vi.advanceTimersByTimeAsync(100);
    await booted;

    expect(Date.now() - startedAt).toBe(100);
    expect(render).toHaveBeenCalledOnce();
    expect(fetch).toHaveBeenCalledTimes(3);
  });

  it('starts the initial page import before the config request resolves', async () => {
    let resolveConfig;
    const configResponse = new Promise((resolve) => { resolveConfig = resolve; });
    const fetch = vi.fn((path) => (
      path === '/config.json' ? configResponse : Promise.resolve(response(BODIES[path]))
    ));
    const preloadRoute = vi.fn(() => Promise.resolve());
    const options = bootOptions({
      fetch,
      location: new URL('https://explorer.test/testnet/tokens'),
      preloadRoute,
    });

    const booted = boot(options);

    expect(preloadRoute).toHaveBeenCalledOnce();
    expect(preloadRoute.mock.calls[0][1]).toBeNull();
    expect(options.createRoot).not.toHaveBeenCalled();

    resolveConfig(response(BODIES['/config.json']));
    await booted;
    expect(options.createRoot).toHaveBeenCalledOnce();
  });

  it('starts route data when config resolves and before the page mounts', async () => {
    let resolveConfig;
    let resolvePage;
    const configResponse = new Promise((resolve) => { resolveConfig = resolve; });
    const pageResponse = new Promise((resolve) => { resolvePage = resolve; });
    const startRouteData = vi.fn(() => new Promise(() => {}));
    const options = bootOptions({
      fetch: vi.fn((path) => (
        path === '/config.json' ? configResponse : Promise.resolve(response(BODIES[path]))
      )),
      location: new URL('https://explorer.test/testnet/blocks'),
      preloadRoute: vi.fn(() => pageResponse),
      startRouteData,
    });

    const booted = boot(options);
    expect(startRouteData).not.toHaveBeenCalled();

    resolveConfig(response(BODIES['/config.json']));
    await vi.waitFor(() => expect(startRouteData).toHaveBeenCalledOnce());
    expect(options.createRoot).not.toHaveBeenCalled();

    resolvePage();
    await booted;
    expect(options.createRoot).toHaveBeenCalledOnce();
  });

  it('mounts after a failed page preload', async () => {
    const options = bootOptions({
      location: new URL('https://explorer.test/mainnet'),
      preloadRoute: vi.fn(() => Promise.reject(new Error('chunk missing'))),
    });

    await expect(boot(options)).resolves.toBeUndefined();

    expect(options.createRoot).toHaveBeenCalledOnce();
    expect(options.createRoot.mock.results[0].value.render).toHaveBeenCalledOnce();
  });
});

describe('boot resource preloads', () => {
  it('does not preload config or theme JSON resources', () => {
    const html = readFileSync(new URL('../../index.html', import.meta.url), 'utf8');
    const jsonPreloads = [...html.matchAll(/<link\b[^>]*>/gi)]
      .map(([tag]) => tag)
      .filter((tag) => /\brel=["']preload["']/i.test(tag))
      .filter((tag) => /\bhref=["']\/(?:config\.json|themes\/[^"']+)["']/i.test(tag));

    expect(jsonPreloads).toEqual([]);
  });
});
