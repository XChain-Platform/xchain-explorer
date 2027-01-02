// Copyright © 2025–2026 Dankest, LLC
// Based on XChain Platform by Dankest, LLC – https://dankest.llc
//
// SPDX-License-Identifier: AGPL-3.0-or-later
//
// This file is part of XChain Platform. Licensed under the GNU Affero
// General Public License v3.0 or later; see LICENSE.md. A commercial
// license (without AGPL source-disclosure terms) is available -
// contact legal@dankest.llc.

// The most waiting rows the data service lists for one chain.
export const WINDOW_ROWS = 500;

export async function loadPending(client, coin, read = client.read) {
    try {
        return await read('pending', { COIN: coin }, { query: { view: 'summary' } });
    } catch (error) {
        if (error?.status !== 400 && error?.status !== 404) throw error;
        return read('pending', { COIN: coin });
    }
}
