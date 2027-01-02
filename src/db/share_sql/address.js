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
 * XChain Explorer - Database statement: the card of an address
 *
 * What an address holds and issued, in one row.
 *
 ********************************************************************/

'use strict';

// Every count runs in the database and seeks an index: index_addresses.address,
// balances.addr_tick, index_tickers.tick, tokens.tick_id and tokens.owner_id.
const ADDRESS_FACTS_SQL = `SELECT
                    a1.id,
                    (SELECT b1.amount FROM balances b1
                        WHERE b1.address_id=a1.id
                            AND b1.tick_id=(SELECT t1.id FROM index_tickers t1 WHERE t1.tick=? LIMIT 1)
                        LIMIT 1) AS gas_amount,
                    (SELECT COUNT(*) FROM balances b2
                        INNER JOIN tokens t2 ON (t2.tick_id=b2.tick_id)
                        WHERE b2.address_id=a1.id) AS tokens_held,
                    (SELECT COUNT(*) FROM tokens t3
                        WHERE t3.owner_id=a1.id) AS tokens_issued
                FROM
                    index_addresses a1
                WHERE
                    a1.address=? AND a1.address COLLATE utf8_bin = ?
                LIMIT 1`;

module.exports = { ADDRESS_FACTS_SQL };
