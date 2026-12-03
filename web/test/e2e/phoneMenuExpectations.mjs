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

export function allPagesText(menu) {
  const pageCount = menu.columns.flat()
    .reduce((count, group) => count + group.items.length, 0);
  return `All ${pageCount} ${menu.label} pages`;
}

export function sampleGroupLink(menu) {
  const group = menu.columns.flat().find(({ single }) => single !== true);
  const item = group?.items[0];

  return item ? { group: group.label, label: item.label, href: item.href } : null;
}

export function phoneMenuExpectations(menus) {
  return menus.map((menu) => ({
    label: menu.label,
    allPages: allPagesText(menu),
    sample: sampleGroupLink(menu),
  }));
}

export function allPagesProblems(expected, shown) {
  const missing = expected
    .filter((row) => !shown.includes(row))
    .map((row) => `Missing row: ${row}`);
  const unexpected = shown
    .filter((row) => !expected.includes(row))
    .map((row) => `Row not expected: ${row}`);

  if (missing.length || unexpected.length) return [...missing, ...unexpected];
  return shown.flatMap((row, index) => (
    row === expected[index] ? [] : [`Row out of order: ${row}`]
  ));
}
