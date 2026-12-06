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

export function taskMenuTriggers(source) {
  return [...source.matchAll(/\blabel:\s*'([^']*)',\s*icon:/g)]
    .map((match) => match[1]);
}

export function startHereTiles(source) {
  return [...source.matchAll(/\{\s*group:\s*'([^']*)',\s*item:\s*'([^']*)'/g)]
    .map((match) => ({ group: match[1], item: match[2] }));
}

export const TOKEN_TAB_ITEMS = Object.freeze([
  { label: 'Overview', group: 'overview', groupLabel: 'Overview' },
  { label: 'Details', group: 'overview', groupLabel: 'Overview' },
  { label: 'History', group: 'overview', groupLabel: 'Overview' },
  { label: 'Holders', group: 'holders-supply', groupLabel: 'Holders and supply' },
  { label: 'Mints', group: 'activity', groupLabel: 'Activity' },
  { label: 'Sends', group: 'activity', groupLabel: 'Activity' },
  { label: 'Issues', group: 'activity', groupLabel: 'Activity' },
  { label: 'Fees', group: 'activity', groupLabel: 'Activity' },
  { label: 'Orders', group: 'trading', groupLabel: 'Trading' },
  { label: 'Bridge transfers', group: 'activity', groupLabel: 'Activity' },
  { label: 'Markets', group: 'trading', groupLabel: 'Trading' },
  { label: 'Airdrops', group: 'activity', groupLabel: 'Activity' },
  { label: 'Callbacks', group: 'activity', groupLabel: 'Activity' },
  { label: 'Destroys', group: 'activity', groupLabel: 'Activity' },
  { label: 'Dispensers', group: 'trading', groupLabel: 'Trading' },
  { label: 'Dispenses', group: 'trading', groupLabel: 'Trading' },
  { label: 'Dividends', group: 'holders-supply', groupLabel: 'Holders and supply' },
  { label: 'Files', group: 'content', groupLabel: 'Content' },
  { label: 'Order matches', group: 'trading', groupLabel: 'Trading' },
  { label: 'Swaps', group: 'trading', groupLabel: 'Trading' },
  { label: 'Swap matches', group: 'trading', groupLabel: 'Trading' },
  { label: 'Sleeps', group: 'activity', groupLabel: 'Activity' },
  { label: 'Links', group: 'content', groupLabel: 'Content' },
  { label: 'Prices', group: 'trading', groupLabel: 'Trading' },
  { label: 'Subtokens', group: 'holders-supply', groupLabel: 'Holders and supply' },
].map(Object.freeze));

export const TASK_MENU_TRIGGERS = Object.freeze([
  'Blockchain',
  'Trade',
  'Network',
  'Developers',
]);

export const PHONE_MENU_ROWS = Object.freeze([
  'All 21 Blockchain pages',
  'All 25 Trade pages',
  'All 29 Network pages',
  'All 14 Developers pages',
]);

export const START_HERE_TILES = Object.freeze([
  { menu: 'Blockchain', group: 'Token Lifecycle', item: 'Tokens' },
  { menu: 'Blockchain', group: 'Utility', item: 'Actions' },
  { menu: 'Blockchain', group: 'Utility', item: 'Blocks' },
  { menu: 'Blockchain', group: 'Utility', item: 'Addresses' },
  { menu: 'Trade', group: 'Orders', item: 'Markets' },
  { menu: 'Trade', group: 'Orders', item: 'Orders' },
  { menu: 'Trade', group: 'Swaps', item: 'Swaps' },
  { menu: 'Trade', group: 'Dispensers', item: 'Dispensers' },
  { menu: 'Network', group: 'Validators & Consensus', item: 'Validators' },
  { menu: 'Network', group: 'Staking', item: 'Stakes' },
  { menu: 'Network', group: 'Governance', item: 'Overview', label: 'Governance' },
  { menu: 'Network', group: 'Validators & Consensus', item: 'Validator Rewards' },
  { menu: 'Developers', group: 'API', item: 'API' },
  { menu: 'Developers', group: 'Smart Contracts', item: 'Contracts' },
  { menu: 'Developers', group: 'Smart Contracts', item: 'Executions' },
  { menu: 'Developers', group: 'Oracles', item: 'Prices' },
].map(Object.freeze));
