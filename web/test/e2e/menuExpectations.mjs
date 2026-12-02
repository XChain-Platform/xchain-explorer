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

export const START_HERE_TILES = Object.freeze([
  { group: 'Token Lifecycle', item: 'Tokens' },
  { group: 'Utility', item: 'Actions' },
  { group: 'Utility', item: 'Blocks' },
  { group: 'Utility', item: 'Addresses' },
  { group: 'Orders', item: 'Markets' },
  { group: 'Orders', item: 'Orders' },
  { group: 'Swaps', item: 'Swaps' },
  { group: 'Dispensers', item: 'Dispensers' },
  { group: 'Validators & Consensus', item: 'Validators' },
  { group: 'Staking', item: 'Stakes' },
  { group: 'Governance', item: 'Overview', label: 'Governance' },
  { group: 'Validators & Consensus', item: 'Validator Rewards' },
  { group: 'API', item: 'API' },
  { group: 'Smart Contracts', item: 'Contracts' },
  { group: 'Smart Contracts', item: 'Executions' },
  { group: 'Oracles', item: 'Prices' },
].map(Object.freeze));
