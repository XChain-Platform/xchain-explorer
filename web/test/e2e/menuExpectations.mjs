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
