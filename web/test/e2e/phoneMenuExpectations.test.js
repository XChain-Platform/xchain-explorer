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

import { describe, expect, it } from 'vitest';

import { menuLinks } from '../../src/shell/menuLinks.js';
import { taskMenuLinks } from '../../src/shell/taskMenuLinks.js';
import { TASK_MENUS } from '../../src/shell/taskMenus.js';
import {
  allPagesProblems,
  allPagesText,
  phoneMenuExpectations,
  sampleGroupLink,
} from './phoneMenuExpectations.mjs';

const links = menuLinks({ legacyBase: 'https://explorer.xchain.io', network: 'testnet' });

describe('phone menu expectations', () => {
  it('uses the network route for flagged list links', () => {
    expect(links.phoneNav.find(({ label }) => label === 'Tokens').href).toBe(
      '/testnet/tokens',
    );
  });

  it('describes every resolved task menu in order', () => {
    const expected = phoneMenuExpectations(links.menus);
    const taskMenus = taskMenuLinks(TASK_MENUS, links);

    expect(expected.map(({ label }) => label)).toEqual([
      'Blockchain', 'Trade', 'Network', 'Developers',
    ]);
    expected.forEach(({ label, allPages }, index) => {
      expect(taskMenus[index].pageCount).toBeGreaterThan(0);
      expect(allPages).toBe(`All ${taskMenus[index].pageCount} ${label} pages`);
    });
  });

  it('skips Blockchain History and samples the first Utility link', () => {
    const blockchain = phoneMenuExpectations(links.menus)[0];
    const utility = links.groups.find(({ label }) => label === 'Utility');
    const blocks = utility.items.find(({ label }) => label === 'Blocks');

    expect(blockchain.sample).toEqual({
      group: 'Utility',
      label: 'Blocks',
      href: blocks.href,
    });
  });

  it('counts all groups and samples the first non-single group', () => {
    const menu = {
      label: 'Example',
      columns: [[
        { label: 'Solo', single: true, items: [{ label: 'Only', href: '/only' }] },
        {
          label: 'Pair',
          items: [{ label: 'First', href: '/first' }, { label: 'Second', href: '/second' }],
        },
      ], [{
        label: 'Trio',
        items: [
          { label: 'Third', href: '/third' },
          { label: 'Fourth', href: '/fourth' },
          { label: 'Fifth', href: '/fifth' },
        ],
      }]],
    };

    expect(allPagesText(menu)).toBe('All 6 Example pages');
    expect(sampleGroupLink(menu)).toEqual({ group: 'Pair', label: 'First', href: '/first' });
  });

  it('returns no sample when every group is single', () => {
    const menu = {
      label: 'Singles',
      columns: [[{ single: true, items: [{ label: 'Only', href: '/only' }] }]],
    };

    expect(sampleGroupLink(menu)).toBeNull();
  });

  it('reports missing, unexpected and out-of-order rows', () => {
    const blockchain = 'All 12 Blockchain pages';
    const trade = 'All 18 Trade pages';
    const network = 'All 10 Network pages';

    expect(allPagesProblems([blockchain, trade], [blockchain, trade])).toEqual([]);
    expect(allPagesProblems([blockchain, trade], [trade])).toEqual([
      `Missing row: ${blockchain}`,
    ]);
    expect(allPagesProblems([blockchain, trade], [blockchain, trade, network])).toEqual([
      `Row not expected: ${network}`,
    ]);
    expect(allPagesProblems([blockchain, trade], [trade, blockchain])).toEqual([
      `Row out of order: ${trade}`,
      `Row out of order: ${blockchain}`,
    ]);
  });
});
