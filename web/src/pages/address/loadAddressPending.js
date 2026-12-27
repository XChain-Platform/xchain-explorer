// Copyright © 2025–2026 Dankest, LLC
// Based on XChain Platform by Dankest, LLC – https://dankest.llc
//
// SPDX-License-Identifier: AGPL-3.0-or-later
//
// This file is part of XChain Platform. Licensed under the GNU Affero
// General Public License v3.0 or later; see LICENSE.md. A commercial
// license (without AGPL source-disclosure terms) is available -
// contact legal@dankest.llc.

export async function loadAddressPending(client, coin, address, read = client.read, options = {}) {
    const query = options.rows
        ? {
            view: 'rows',
            section: options.tab,
            limit: options.limit ?? 10,
            page: options.page ?? 1,
        }
        : { view: 'summary' };
    try {
        return await read('addressPending', { COIN: coin, ADDRESS: address }, { query });
    } catch (error) {
        if(error?.status !== 404 && error?.status !== 400) throw error;
        return read('addressPending', { COIN: coin, ADDRESS: address });
    }
}
