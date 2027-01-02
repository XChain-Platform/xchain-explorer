/*********************************************************************
 *
 * Copyright © 2025–2027 Dankest, LLC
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
 * XChain Explorer - Database statements: the card of an action
 *
 * The parts of one action are counted and summed in the database, and so are the
 * other actions of a batch's transaction.
 *
 ********************************************************************/

'use strict';

// The tables whose rows are the parts of one action, and the extra column each adds.
const PART_TABLES = Object.freeze({
    SEND: { table: 'sends', extra: 'destination_id' },
    DESTROY: { table: 'destroys', extra: null },
    AIRDROP: { table: 'airdrops', extra: 'list_action_index' }
});

/** Sum up the parts of one action; every table seeks its action_index index. */
function partsSql(type){
    const { table, extra } = PART_TABLES[type];
    const valid = "s1.status='valid'";
    const value = 'CAST(m.amount AS DECIMAL(65,18))';
    const extraColumn = extra
        ? `COALESCE(MIN(CASE WHEN ${valid} THEN m.${extra} END), MIN(m.${extra}))` : 'NULL';
    return `SELECT
                    p.leg_count, p.token_count, p.valid_legs, p.valid_tokens, p.total, p.valid_total,
                    p.any_status, p.extra_id,
                    t1.tick AS any_tick, t2.tick AS valid_tick, m1.memo
                    ${type === 'SEND' ? ', a1.address AS any_destination' : ''}
                    ${type === 'AIRDROP' ? ', (SELECT COUNT(DISTINCT c1.address_id) FROM credits c1 WHERE c1.action_index=p.action_index) AS reached' : ''}
                FROM (SELECT
                        m.action_index,
                        COUNT(*) AS leg_count,
                        COUNT(DISTINCT m.tick_id) AS token_count,
                        SUM(CASE WHEN ${valid} THEN 1 ELSE 0 END) AS valid_legs,
                        COUNT(DISTINCT CASE WHEN ${valid} THEN m.tick_id END) AS valid_tokens,
                        CAST(SUM(${value}) AS CHAR) AS total,
                        CAST(SUM(CASE WHEN ${valid} THEN ${value} ELSE 0 END) AS CHAR) AS valid_total,
                        MIN(s1.status) AS any_status,
                        MIN(m.tick_id) AS any_tick_id,
                        MIN(CASE WHEN ${valid} THEN m.tick_id END) AS valid_tick_id,
                        MIN(m.memo_id) AS memo_id,
                        ${extraColumn} AS extra_id
                    FROM ${table} m
                        LEFT JOIN index_statuses s1 ON (s1.id=m.status_id)
                    WHERE m.action_index=?
                    GROUP BY m.action_index) p
                    LEFT JOIN index_tickers t1 ON (t1.id=p.any_tick_id)
                    LEFT JOIN index_tickers t2 ON (t2.id=p.valid_tick_id)
                    LEFT JOIN index_memos m1 ON (m1.id=p.memo_id)
                    ${type === 'SEND' ? 'LEFT JOIN index_addresses a1 ON (a1.id=p.extra_id)' : ''}`;
}

// Count the other actions of a batch's transaction by type; seeks actions.tx_index.
const MEMBERS_SQL = `SELECT a1.action, COUNT(*) AS members
                FROM actions m LEFT JOIN index_actions a1 ON (a1.id=m.action_id)
                WHERE m.tx_index=? AND m.action_index!=?
                GROUP BY a1.action`;

module.exports = { partsSql, MEMBERS_SQL, PART_TABLES };
