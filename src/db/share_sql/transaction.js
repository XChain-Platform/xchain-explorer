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
 * XChain Explorer - Database statement: the card of a transaction
 *
 * A transaction with its actions, counted by type and format.
 *
 ********************************************************************/

'use strict';

// One row per action type and format, never one per action. Seeks the unique
// index_transactions.hash, then transactions.tx_hash_id (or tx_index) and actions.tx_index.
function transactionSql(byHash){
    return `SELECT
                    m.tx_index,
                    t1.hash AS tx_hash,
                    b1.block_index,
                    b1.block_time AS timestamp,
                    a1.address AS source,
                    a3.action,
                    a2.action_format,
                    COUNT(a2.action_index) AS members,
                    MIN(a2.action_index) AS action_index
                FROM
                    transactions m
                    INNER JOIN index_transactions t1 ON (t1.id=m.tx_hash_id)
                    INNER JOIN blocks             b1 ON (b1.block_index=m.block_index)
                    LEFT  JOIN index_addresses    a1 ON (a1.id=m.source_id)
                    LEFT  JOIN actions            a2 ON (a2.tx_index=m.tx_index)
                    LEFT  JOIN index_actions      a3 ON (a3.id=a2.action_id)
                WHERE
                    ${byHash ? 't1.hash' : 'm.tx_index'}=?
                GROUP BY
                    m.tx_index, t1.hash, b1.block_index, b1.block_time, a1.address, a3.action, a2.action_format`;
}

module.exports = { transactionSql };
