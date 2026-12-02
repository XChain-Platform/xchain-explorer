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

export function sheetLabel(text) {
  return text.replace(/\s*\(?[\d,]+\)?\s*$/, '').trim();
}

export function moreSheetGroups(tabs, query = '') {
  const normalizedQuery = query.toLocaleLowerCase();
  const groups = new Map();

  tabs.filter(({ label }) => (
    label.toLocaleLowerCase().includes(normalizedQuery)
  )).forEach((tab) => {
    const group = tab.group ?? '';
    if (!groups.has(group)) {
      groups.set(group, {
        label: tab.groupLabel ?? '',
        items: [],
      });
    }
    groups.get(group).items.push(tab.label);
  });

  return [...groups.values()];
}

function sameMembers(left, right) {
  if (left.length !== right.length) return false;

  const remaining = [...right];
  return left.every((item) => {
    const index = remaining.indexOf(item);
    if (index === -1) return false;
    remaining.splice(index, 1);
    return true;
  });
}

export function moreSheetProblems(expected, shown) {
  const problems = [];
  const expectedLabels = expected.map(({ label }) => label);
  const shownLabels = shown.map(({ label }) => label);

  expectedLabels.filter((label) => !shownLabels.includes(label)).forEach((label) => {
    problems.push(`More sheet group "${label}" is missing`);
  });
  shownLabels.filter((label) => !expectedLabels.includes(label)).forEach((label) => {
    problems.push(`More sheet group "${label}" was not expected`);
  });
  if (sameMembers(expectedLabels, shownLabels)
    && expectedLabels.some((label, index) => shownLabels[index] !== label)) {
    problems.push(
      `More sheet groups are out of order: expected ${expectedLabels.join(', ')}; shown ${shownLabels.join(', ')}`,
    );
  }

  expected.forEach((expectedGroup) => {
    const shownGroup = shown.find(({ label }) => label === expectedGroup.label);
    if (!shownGroup) return;

    expectedGroup.items.filter((label) => !shownGroup.items.includes(label)).forEach((label) => {
      problems.push(`More sheet group "${expectedGroup.label}" is missing label "${label}"`);
    });
    shownGroup.items.filter((label) => !expectedGroup.items.includes(label)).forEach((label) => {
      problems.push(`More sheet group "${expectedGroup.label}" has unexpected label "${label}"`);
    });
    if (sameMembers(expectedGroup.items, shownGroup.items)
      && expectedGroup.items.some((label, index) => shownGroup.items[index] !== label)) {
      problems.push(
        `More sheet group "${expectedGroup.label}" has labels out of order: expected ${expectedGroup.items.join(', ')}; shown ${shownGroup.items.join(', ')}`,
      );
    }
  });

  return problems;
}
