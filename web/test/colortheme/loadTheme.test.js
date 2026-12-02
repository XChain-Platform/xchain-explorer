// Copyright © 2025–2026 Dankest, LLC
// Based on XChain Platform by Dankest, LLC – https://dankest.llc
//
// SPDX-License-Identifier: AGPL-3.0-or-later
//
// This file is part of XChain Platform. Licensed under the GNU Affero
// General Public License v3.0 or later; see LICENSE.md. A commercial
// license (without AGPL source-disclosure terms) is available -
// contact legal@dankest.llc.

import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { describe, expect, it, vi } from 'vitest';

import {
  applyThemeTokens,
  colorMode,
  pickThemeSource,
} from '../../src/theme/loadTheme.js';

const midnightPath = resolve(process.cwd(), '../xchain-wallet/themes/midnight.json');
const midnight = JSON.parse(readFileSync(midnightPath, 'utf8'));

function stubRoot() {
  return {
    properties: [],
    attributes: [],
    style: {
      setProperty(name, value) {
        this.owner.properties.push([name, value]);
      },
      owner: null,
    },
    setAttribute(name, value) {
      this.attributes.push([name, value]);
    },
  };
}

function rootWithRecorder() {
  const root = stubRoot();
  root.style.owner = root;
  return root;
}

describe('pickThemeSource', () => {
  it('prefers a requested indexed theme and remembers it', () => {
    expect(pickThemeSource({
      search: '?theme=midnight',
      indexIds: new Set(['midnight']),
      storedId: null,
      config: {},
    })).toEqual({ kind: 'id', id: 'midnight', remember: true });
  });

  it('falls back from an unknown request to an indexed stored theme', () => {
    expect(pickThemeSource({
      search: '?theme=nope',
      indexIds: new Set(['midnight']),
      storedId: 'midnight',
      config: { theme: { default: 'daylight' } },
    })).toEqual({ kind: 'id', id: 'midnight', remember: false });
  });

  it('falls back from an unknown stored theme to a same-origin file', () => {
    expect(pickThemeSource({
      search: '',
      indexIds: new Set(['midnight']),
      storedId: 'unknown',
      config: { theme: { file: '/themes/custom.json' } },
    })).toEqual({ kind: 'file', path: '/themes/custom.json' });
  });

  it.each([
    'https://example.org/t.json',
    '//example.org/t.json',
  ])('rejects non-same-origin file %s and uses the default', (file) => {
    expect(pickThemeSource({
      search: '',
      indexIds: new Set(),
      storedId: null,
      config: { theme: { file, default: 'midnight' } },
    })).toEqual({ kind: 'id', id: 'midnight', remember: false });
  });

  it('returns null when no source is usable', () => {
    expect(pickThemeSource({
      search: '',
      indexIds: new Set(),
      storedId: null,
      config: { theme: { file: 'themes/custom.json', default: '' } },
    })).toBeNull();
  });
});

describe('colorMode', () => {
  it('returns dark when the dark media query matches', () => {
    const matchMedia = vi.fn(() => ({ matches: true }));

    expect(colorMode(matchMedia)).toBe('dark');
    expect(matchMedia).toHaveBeenCalledWith('(prefers-color-scheme: dark)');
  });

  it('returns light when the dark media query does not match', () => {
    expect(colorMode(() => ({ matches: false }))).toBe('light');
  });

  it('returns light without matchMedia', () => {
    expect(colorMode()).toBe('light');
  });
});

describe('applyThemeTokens', () => {
  const valid = () => ({ ok: true, errors: [] });

  it('applies only the wallet Midnight light theme tokens', () => {
    const root = rootWithRecorder();
    const theme = structuredClone(midnight);
    theme.modes.light.tokens.color = 'red';

    const result = applyThemeTokens(root, theme, 'light', valid);

    expect(result).toEqual({ applied: true, count: root.properties.length });
    expect(root.properties).toContainEqual(['--xc-bg', '#F4F1FF']);
    expect(root.properties.every(([name]) => name.startsWith('--xc-'))).toBe(true);
    expect(root.properties).not.toContainEqual(['color', 'red']);
    expect(root.attributes).toEqual([['data-xc-theme', 'light']]);
  });

  it('applies the wallet Midnight dark theme tokens', () => {
    const root = rootWithRecorder();

    const result = applyThemeTokens(root, midnight, 'dark', valid);

    expect(result.applied).toBe(true);
    expect(root.properties).toContainEqual(['--xc-bg', '#080B18']);
    expect(root.attributes).toEqual([['data-xc-theme', 'dark']]);
  });

  it('validates once and changes nothing when validation fails', () => {
    const root = rootWithRecorder();
    const validate = vi.fn(() => ({ ok: false, errors: ['bad'] }));

    expect(applyThemeTokens(root, midnight, 'light', validate)).toEqual({
      applied: false,
      errors: ['bad'],
    });
    expect(validate).toHaveBeenCalledTimes(1);
    expect(root.properties).toEqual([]);
    expect(root.attributes).toEqual([]);
  });

  it('changes nothing when the requested mode is missing', () => {
    const root = rootWithRecorder();

    expect(applyThemeTokens(root, { modes: { light: { tokens: {} } } }, 'dark', valid)).toEqual({
      applied: false,
      errors: ['missing mode dark'],
    });
    expect(root.properties).toEqual([]);
    expect(root.attributes).toEqual([]);
  });
});
