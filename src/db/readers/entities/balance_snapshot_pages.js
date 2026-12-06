/*********************************************************************
 *
 * Copyright © 2025–2026 Dankest, LLC
 * Based on XChain Platform by Dankest, LLC – https://dankest.llc
 *
 * SPDX-License-Identifier: AGPL-3.0-or-later
 *
 * This file is part of XChain Platform. Licensed under the GNU Affero
 * General Public License v3.0 or later; see LICENSE.md. A commercial
 * license (without AGPL source-disclosure terms) is available -
 * contact legal@dankest.llc.
 *
 **********************************************************************
 *
 * XChain Explorer - bounded address balance snapshot pages
 *
 ********************************************************************/

'use strict';

const BALANCE_PAGE_SIZE = 100;

class AddressBalanceSnapshotPages {
    // Keep the ceiling and page cursor on tick_id so addr_tick bounds every read
    // within one address instead of sorting the address's full balance set.
    async getAddressBalanceCeiling(config, address) {
        const query = `SELECT m.tick_id AS balance_cursor
                    FROM index_addresses a1
                    INNER JOIN balances m ON (m.address_id=a1.id)
                    WHERE a1.address=? AND a1.address COLLATE utf8_bin = ?
                    ORDER BY m.tick_id DESC
                    LIMIT 1`;
        const results = await this.doQuery(config, query, [address, address]) || [];
        return results.length ? String(results[0].balance_cursor) : '0';
    }

    async getAddressBalancesPage(config, address, afterTickId, upToTickId) {
        const cursor = afterTickId === undefined || afterTickId === null
            ? '0' : String(afterTickId);
        const ceiling = upToTickId === undefined || upToTickId === null
            ? cursor : String(upToTickId);
        const query = `SELECT
                        m.tick_id AS balance_cursor,
                        t1.tick,
                        m.amount
                    FROM
                        balances m
                        INNER JOIN index_tickers   t1 ON (t1.id=m.tick_id)
                        INNER JOIN index_addresses a1 ON (a1.id=m.address_id)
                    WHERE
                        a1.address=? AND a1.address COLLATE utf8_bin = ?
                        AND m.tick_id>? AND m.tick_id<=?
                    ORDER BY m.tick_id ASC
                    LIMIT ?`;
        const results = await this.doQuery(config, query,
            [address, address, cursor, ceiling, BALANCE_PAGE_SIZE]) || [];
        const balances = results.map((row) => ({ tick: row.tick, amount: row.amount }));
        const last = results[results.length - 1];
        return {
            balances,
            nextCursor: last ? String(last.balance_cursor) : null,
            done: results.length < BALANCE_PAGE_SIZE || (last && String(last.balance_cursor) === ceiling)
        };
    }
}

module.exports = AddressBalanceSnapshotPages.prototype;
