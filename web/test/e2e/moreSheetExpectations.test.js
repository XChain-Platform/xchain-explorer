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

import { TOKEN_TABS } from '../../src/pages/token/tokenTabs.js';
import {
  moreSheetGroups,
  moreSheetProblems,
  sheetLabel,
} from './moreSheetExpectations.mjs';

const strip = [...TOKEN_TABS.visible, ...TOKEN_TABS.more];
const expectedGroups = [
  {
    label: 'Overview',
    items: ['Overview', 'Details', 'History'],
  },
  {
    label: 'Holders and supply',
    items: ['Holders', 'Dividends', 'Subtokens'],
  },
  {
    label: 'Activity',
    items: [
      'Mints',
      'Sends',
      'Issues',
      'Fees',
      'Bridge transfers',
      'Airdrops',
      'Callbacks',
      'Destroys',
      'Sleeps',
    ],
  },
  {
    label: 'Trading',
    items: [
      'Orders',
      'Markets',
      'Dispensers',
      'Dispenses',
      'Order matches',
      'Swaps',
      'Swap matches',
      'Prices',
    ],
  },
  {
    label: 'Content',
    items: ['Files', 'Links'],
  },
];

describe('More sheet expectations', () => {
  it('removes parenthesized and unparenthesized trailing counts', () => {
    expect(sheetLabel('Sends (1,234)')).toBe('Sends');
    expect(sheetLabel('Holders 12')).toBe('Holders');
    expect(sheetLabel('Overview')).toBe('Overview');
  });

  it('groups every token tab once in first-seen strip order', () => {
    const groups = moreSheetGroups(strip);

    expect(groups).toEqual(expectedGroups);
    expect(groups.map(({ label }) => label)).toEqual([
      'Overview',
      'Holders and supply',
      'Activity',
      'Trading',
      'Content',
    ]);
    expect(groups.flatMap(({ items }) => items)).toHaveLength(25);
    expect(new Set(groups.flatMap(({ items }) => items)).size).toBe(25);
  });

  it.each(['se', 'SE'])('matches the find query %s without changing group order', (query) => {
    expect(moreSheetGroups(strip, query)).toEqual([
      { label: 'Activity', items: ['Sends'] },
      { label: 'Trading', items: ['Dispensers', 'Dispenses'] },
    ]);
  });

  it('omits every group when the find query matches nothing', () => {
    expect(moreSheetGroups(strip, 'no such token tab')).toEqual([]);
  });

  it('reports no problems for equal groups', () => {
    expect(moreSheetProblems(expectedGroups, expectedGroups)).toEqual([]);
  });

  it('names a missing label and its group', () => {
    const shown = structuredClone(expectedGroups);
    shown[2].items.splice(1, 1);

    expect(moreSheetProblems(expectedGroups, shown)).toEqual([
      'More sheet group "Activity" is missing label "Sends"',
    ]);
  });

  it('names an unexpected label and its group', () => {
    const shown = structuredClone(expectedGroups);
    shown[2].items.push('Extra activity');

    expect(moreSheetProblems(expectedGroups, shown)).toEqual([
      'More sheet group "Activity" has unexpected label "Extra activity"',
    ]);
  });

  it('names a group and its swapped labels', () => {
    const shown = structuredClone(expectedGroups);
    [shown[2].items[0], shown[2].items[1]] = [shown[2].items[1], shown[2].items[0]];

    expect(moreSheetProblems(expectedGroups, shown)).toEqual([
      expect.stringMatching(/Activity.*Mints.*Sends.*Sends.*Mints/),
    ]);
  });

  it('names a missing group', () => {
    const shown = expectedGroups.filter(({ label }) => label !== 'Content');

    expect(moreSheetProblems(expectedGroups, shown)).toEqual([
      'More sheet group "Content" is missing',
    ]);
  });

  it('names an unexpected group', () => {
    const shown = [...expectedGroups, { label: 'Extra group', items: [] }];

    expect(moreSheetProblems(expectedGroups, shown)).toEqual([
      'More sheet group "Extra group" was not expected',
    ]);
  });

  it('names groups when their order changes', () => {
    const shown = structuredClone(expectedGroups);
    [shown[0], shown[1]] = [shown[1], shown[0]];

    expect(moreSheetProblems(expectedGroups, shown)).toEqual([
      expect.stringMatching(/Overview.*Holders and supply.*Holders and supply.*Overview/),
    ]);
  });
});
