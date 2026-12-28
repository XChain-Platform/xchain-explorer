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

import { describe, expect, it, vi } from 'vitest';

import { TOKEN_TABS } from '../../src/pages/token/tokenTabs.js';
import { menuLinks } from '../../src/shell/menuLinks.js';
import { TASK_MENUS } from '../../src/shell/taskMenus.js';
import {
  PHONE_MENU_ROWS,
  START_HERE_TILES,
  TASK_MENU_TRIGGERS,
  TOKEN_TAB_ITEMS,
} from './menuExpectations.mjs';
import { phoneMenuExpectations } from './phoneMenuExpectations.mjs';

vi.mock('node:fs/promises', async (importOriginal) => {
  const actual = await importOriginal();
  const readFile = vi.fn(async (url, ...args) => {
    const target = String(url);
    if (target.endsWith('/endpoints.json')) return JSON.stringify({ exceptions: {} });
    if (target.endsWith('/pageInventory.json')) {
      return actual.readFile(`${process.cwd()}/web/src/legacy/pageInventory.json`, ...args);
    }
    return actual.readFile(url, ...args);
  });
  return { ...actual, default: { ...actual, readFile }, readFile };
});
vi.mock('@playwright/test', () => ({
  expect: vi.fn(),
  test: { describe: Object.assign(vi.fn(), { configure: vi.fn() }) },
}));

const {
  READY_TIMEOUT_MS,
  rateGateTimeout,
  sheetGroup,
  shouldCountConsoleMessage,
  shouldCountFailedRequest,
} = await import('./routes.spec.mjs');
const { dollarWithin, tokenOwner } = await import('./acceptance.spec.mjs');

const origin = 'https://explorer-beta.xchain.io';
const mainFrame = {};
const sandboxFrame = {};
const page = {
  mainFrame: () => mainFrame,
  url: () => `${origin}/TDOGE/token/VELVETDUCK`,
};

function request(url, frame = mainFrame) {
  return {
    frame: () => frame,
    url: () => url,
  };
}

describe('acceptance data helpers', () => {
  it('reads the owner from a token detail payload', () => {
    expect(tokenOwner({ owner: '1XChainOwner' })).toBe('1XChainOwner');
  });

  it('returns null for a token list row without an owner', () => {
    expect(tokenOwner({ tick: 'ZZZZZZZZZZZZ', supply: '0' })).toBeNull();
  });

  it('accepts an exact zero dollar value for a zero balance', () => {
    expect(dollarWithin('$0.00', 0, 59408).ok).toBe(true);
  });

  it('rejects a nonzero dollar value for a zero balance', () => {
    expect(dollarWithin('$1.00', 0, 59408).ok).toBe(false);
  });
});

describe('route expectation snapshots', () => {
  it('allows slow live API reads to finish before checking route readiness', () => {
    expect(READY_TIMEOUT_MS).toBeGreaterThanOrEqual(60000);
  });

  it('matches the real token tabs and task menus', () => {
    const tokenTabs = [...TOKEN_TABS.visible, ...TOKEN_TABS.more]
      .map(({ label, group, groupLabel }) => ({ label, group, groupLabel }));
    const startHereTiles = TASK_MENUS.flatMap((menu) => menu.featured
      .map(({ group, item, label }) => ({
        menu: menu.label,
        group,
        item,
        ...(label ? { label } : {}),
      })));
    const links = menuLinks({
      legacyBase: 'https://explorer.xchain.io',
      network: 'testnet',
    });
    const phoneMenuRows = phoneMenuExpectations(links.menus)
      .map(({ allPages }) => allPages);

    expect(TOKEN_TAB_ITEMS).toEqual(tokenTabs);
    expect(TASK_MENU_TRIGGERS).toEqual(TASK_MENUS.map(({ label }) => label));
    expect(PHONE_MENU_ROWS).toEqual(phoneMenuRows);
    expect(START_HERE_TILES).toEqual(startHereTiles);
  });
});

describe('failed request filter', () => {
  it('counts a same-origin API failure from the main frame', () => {
    expect(shouldCountFailedRequest(
      request(`${origin}/TBTC/api/token/XCHAIN`),
      page,
    )).toBe(true);
  });

  it.each([
    'https://ooakosimo.github.io/velvetduck-xchain-lab/velvetduck.png',
    'https://cdnjs.cloudflare.com/ajax/libs/p5.js/1.9.4/p5.min.js',
  ])('ignores the cross-origin token failure %s', (url) => {
    expect(shouldCountFailedRequest(request(url), page)).toBe(false);
  });

  it('ignores a same-origin failure from the sandboxed token frame', () => {
    expect(shouldCountFailedRequest(
      request(`${origin}/relay`, sandboxFrame),
      page,
    )).toBe(false);
  });
});

describe('console message filter', () => {
  it('counts a same-origin message', () => {
    expect(shouldCountConsoleMessage(`${origin}/assets/app.js`, page)).toBe(true);
  });

  it('counts a message without a URL', () => {
    expect(shouldCountConsoleMessage('', page)).toBe(true);
  });

  it('ignores a cdnjs message', () => {
    expect(shouldCountConsoleMessage(
      'https://cdnjs.cloudflare.com/ajax/libs/p5.js/1.9.4/p5.min.js',
      page,
    )).toBe(false);
  });

  it('ignores a message from an about:srcdoc frame', () => {
    expect(shouldCountConsoleMessage('about:srcdoc', page)).toBe(false);
  });
});

describe('rate gate timeout', () => {
  it('adds the wait and a 30 second margin to the running timeout', () => {
    expect(rateGateTimeout(30000, 45000)).toBe(105000);
  });

  it('reports waits over the 120 second cap', () => {
    expect(() => rateGateTimeout(30000, 200000)).toThrow(
      'RateLimit-Reset wait of 200000 ms exceeds the 120000 ms cap',
    );
  });
});

describe('More sheet group normalization', () => {
  it('trims the group label and removes counts from item labels', () => {
    expect(sheetGroup(' Activity ', ['Sends (1,234)', 'Fees 0'])).toEqual({
      label: 'Activity',
      items: ['Sends', 'Fees'],
    });
  });

  it('keeps item labels that have no trailing count', () => {
    expect(sheetGroup('Overview', ['Overview', 'Details'])).toEqual({
      label: 'Overview',
      items: ['Overview', 'Details'],
    });
  });
});
