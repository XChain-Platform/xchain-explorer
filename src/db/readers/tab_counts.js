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
 **********************************************************************
 *
 * XChain Explorer - page tab counts
 *
 * Counts the visible data tabs on address and token pages with a bounded set
 * of statements. Each count keeps the membership rules of its list route.
 *
 ********************************************************************/

'use strict';

const { countTotal } = require('../query_sql/data_totals.js');
const { listQueryArgs } = require('../query_sql/data_rows.js');
const { resolveActionSource, laneStatement } = require('../query_sql/where_source_lanes.js');

const ADDRESS_COUNTS_SQL = `WITH subject AS (
        SELECT (SELECT id FROM index_addresses WHERE address=? LIMIT 1) AS id
    )
    SELECT
        (SELECT COUNT(*)
            FROM credits m
            INNER JOIN actions a1 ON (a1.action_index=m.action_index)
            INNER JOIN blocks b1 ON (b1.block_index=a1.block_index)
            WHERE m.address_id=subject.id) AS credits,
        (SELECT COUNT(*)
            FROM debits m
            INNER JOIN actions a1 ON (a1.action_index=m.action_index)
            INNER JOIN blocks b1 ON (b1.block_index=a1.block_index)
            WHERE m.address_id=subject.id) AS debits,
        (SELECT COUNT(*)
            FROM escrows m
            INNER JOIN actions a1 ON (a1.action_index=m.action_index)
            INNER JOIN blocks b1 ON (b1.block_index=a1.block_index)
            WHERE m.address_id=subject.id) AS escrows,
        (SELECT COUNT(*)
            FROM contract_executions m
            INNER JOIN actions a1 ON (a1.action_index=m.action_index)
            INNER JOIN blocks b1 ON (b1.block_index=a1.block_index)
            WHERE m.caller_id=subject.id) AS executions,
        0 AS fees,
        0 AS sends
    FROM subject`;

const TOKEN_COUNTS_SQL = `WITH subject AS (
        SELECT (SELECT id FROM index_tickers WHERE tick=? LIMIT 1) AS id
    )
    SELECT
        (SELECT COUNT(*)
            FROM mappings_actions m
            WHERE m.action_index IS NOT NULL
                AND m.type_id=1 AND m.id=subject.id) AS history,
        (SELECT COUNT(*)
            FROM balances m
            INNER JOIN tokens t4 ON (t4.tick_id=m.tick_id)
            WHERE m.address_id IS NOT NULL AND m.tick_id=subject.id) AS holders,
        (SELECT COUNT(*)
            FROM issues m
            INNER JOIN actions a1 ON (a1.action_index=m.action_index)
            INNER JOIN blocks b1 ON (b1.block_index=a1.block_index)
            WHERE m.tick_id=subject.id) AS issues,
        (SELECT COUNT(*)
            FROM mints m
            INNER JOIN actions a1 ON (a1.action_index=m.action_index)
            INNER JOIN blocks b1 ON (b1.block_index=a1.block_index)
            WHERE m.tick_id=subject.id) AS mints,
        (SELECT COUNT(DISTINCT m.action_index)
            FROM sends m
            INNER JOIN actions a1 ON (a1.action_index=m.action_index)
            INNER JOIN blocks b1 ON (b1.block_index=a1.block_index)
            WHERE m.tick_id=subject.id) AS sends
    FROM subject`;

function numericCounts(rows, keys){
    const row = rows && rows[0] ? rows[0] : {};
    return Object.fromEntries(keys.map((key) => [key, Number(row[key]) || 0]));
}

function listCountConfig(config, method){
    const listConfig = structuredClone(config);
    listConfig.type = 'api';
    Object.assign(listConfig.data, {
        method,
        type: 'address',
        query: { limit: 1 },
        sql: {
            order: null,
            limit: null,
            where: { data: '', offset: '', offsetArgs: [] }
        },
        offset: { action: null, start: null, stop: null }
    });
    return listConfig;
}

async function listTotal(db, config, method){
    const listConfig = listCountConfig(config, method);
    const [, args, count] = await db.getQuery(listConfig);
    await resolveActionSource(db, listConfig);
    const countSql = Array.isArray(count) ? count[0] : count;
    const statement = laneStatement(listConfig, countSql);
    const countArgs = listQueryArgs(db, listConfig, Array.isArray(count) ? count[1] : args);
    return countTotal(db, listConfig, statement, countArgs);
}

class TabCountReaders {
    async getAddressCounts(config){
        const rows = await this.doQuery(config, ADDRESS_COUNTS_SQL, [config.data.search]);
        const counts = numericCounts(rows, ['credits', 'debits', 'escrows', 'executions', 'fees', 'sends']);
        [counts.fees, counts.sends] = await Promise.all([
            listTotal(this, config, 'getFees'),
            listTotal(this, config, 'getSends')
        ]);
        return [counts];
    }

    async getTokenCounts(config){
        const rows = await this.doQuery(config, TOKEN_COUNTS_SQL, [config.data.search]);
        return [numericCounts(rows, ['history', 'holders', 'issues', 'mints', 'sends'])];
    }
}

module.exports = TabCountReaders.prototype;
