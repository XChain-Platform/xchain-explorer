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

import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';

import { TASK_MENUS } from '../../src/shell/taskMenus.js';
import { startHereTiles, taskMenuTriggers } from './menuExpectations.mjs';

const source = readFileSync('web/src/shell/taskMenus.js', 'utf8');

describe('menu expectations', () => {
  it('reads the four task menu triggers from the real source', () => {
    expect(taskMenuTriggers(source)).toEqual(TASK_MENUS.map((menu) => menu.label));
    expect(taskMenuTriggers(source)).toEqual(['Blockchain', 'Trade', 'Network', 'Developers']);
  });

  it('reads all 16 Start here tiles from the real source', () => {
    const tiles = startHereTiles(source);

    expect(tiles).toEqual(TASK_MENUS.flatMap((menu) => menu.featured
      .map(({ group, item }) => ({ group, item }))));
    expect(tiles).toHaveLength(16);
    expect(tiles).toContainEqual({
      group: 'Validators & Consensus',
      item: 'Validator Rewards',
    });
  });

  it('ignores column group names and note values', () => {
    const fixture = `
      {
        label: 'Example',
        icon: ExampleIcon,
        note: 'Menu note',
        featured: [
          { group: 'First Group', item: 'First Item', note: 'First note' },
          {
            group: 'Second Group',
            item: 'Second Item',
            note: 'Second note',
          },
        ],
        columns: [['First Group'], ['Second Group', 'Notes']],
      }
    `;

    expect(taskMenuTriggers(fixture)).toEqual(['Example']);
    expect(startHereTiles(fixture)).toEqual([
      { group: 'First Group', item: 'First Item' },
      { group: 'Second Group', item: 'Second Item' },
    ]);
  });

  it('returns empty lists for a source with no matches', () => {
    expect(taskMenuTriggers('const menus = [];')).toEqual([]);
    expect(startHereTiles('const menus = [];')).toEqual([]);
  });
});
