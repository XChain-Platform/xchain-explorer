// Copyright © 2025–2026 Dankest, LLC
// Based on XChain Platform by Dankest, LLC – https://dankest.llc
//
// SPDX-License-Identifier: AGPL-3.0-or-later
//
// This file is part of XChain Platform. Licensed under the GNU Affero
// General Public License v3.0 or later; see LICENSE.md. A commercial
// license (without AGPL source-disclosure terms) is available -
// contact legal@dankest.llc.

export const NETWORK_STORAGE_KEY = 'xchain-explorer.network';

export function readNetwork(storage, networks) {
  if (!storage) {
    return null;
  }

  try {
    const network = storage.getItem(NETWORK_STORAGE_KEY);
    return networks.includes(network) ? network : null;
  } catch {
    return null;
  }
}

export function writeNetwork(storage, network, networks) {
  if (!storage || !networks.includes(network)) {
    return false;
  }

  try {
    storage.setItem(NETWORK_STORAGE_KEY, network);
    return true;
  } catch {
    return false;
  }
}
