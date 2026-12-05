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

export const HEADER_GAP_MIN_PX = 8;

const DETAIL_SAMPLE_PATHS = [
  '/TBTC/block/163708',
  '/TBTC/dispenser/39',
  '/TBTC/market/XCHAIN/BTC',
  '/TBTC/contract/563',
  '/TBTC/checkpoint/164616',
  '/TBTC/execution/1',
  '/TBTC/action/567',
  '/TBTC/token/XCHAIN',
];

export function headerGapPaths(inventory, extraPaths = []) {
  const inventoryPaths = inventory
    .filter(({ path, status }) => status === 'new' && !path.includes(':'))
    .map(({ path }) => path);

  return [...new Set([...inventoryPaths, ...DETAIL_SAMPLE_PATHS, ...extraPaths])];
}

export function measureHeaderGap() {
  function hasVisibleColor(value) {
    const color = value.trim().toLowerCase();
    if (!color || color === 'transparent') return false;

    const functionalColor = color.match(/^(?:rgba|hsla)\((.*)\)$/);
    if (!functionalColor) return true;

    const components = functionalColor[1].split(',');
    const slashAlpha = functionalColor[1].match(/\/\s*([\d.]+%?)/);
    const alpha = slashAlpha?.[1] ?? (components.length === 4 ? components[3] : null);
    if (alpha === null) return true;

    return Number.parseFloat(alpha) > 0;
  }

  function elementLabel(element) {
    const classes = [...element.classList].slice(0, 3);
    return `${element.tagName.toLowerCase()}${classes.map((name) => `.${name}`).join('')}`;
  }

  const header = document.querySelector('header');
  const main = document.querySelector('main');
  if (!header || !main) return { gap: null, selector: null };

  const content = [...main.querySelectorAll('*')].find((element) => {
    const box = element.getBoundingClientRect();
    if (box.height <= 8 || box.width <= 40) return false;

    const style = getComputedStyle(element);
    const hasBorder = Number.parseFloat(style.borderTopWidth) > 0
      && style.borderTopStyle !== 'none'
      && style.borderTopStyle !== 'hidden'
      && hasVisibleColor(style.borderTopColor);
    const tag = element.tagName.toLowerCase();

    return hasBorder || hasVisibleColor(style.backgroundColor) || tag === 'h1' || tag === 'p';
  });

  if (!content) return { gap: null, selector: null };

  return {
    gap: content.getBoundingClientRect().top - header.getBoundingClientRect().bottom,
    selector: elementLabel(content),
  };
}
