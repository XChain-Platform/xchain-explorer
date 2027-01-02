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
 * XChain Explorer - statements of the icon worker
 *
 * The worker reads three things and writes nothing. Every statement walks a primary
 * key or looks up a unique name, and every one has a limit, because tens of
 * thousands of tokens name no picture and all of them are looked at in each round.
 *
 ********************************************************************/

'use strict';

// The next tokens in the order of the primary key. Args: the last id seen, how many.
const TOKEN_STEP_QUERY = 'SELECT id, tick_id, description FROM tokens WHERE id>? ORDER BY id ASC LIMIT ?';

const marks = (count) => new Array(count).fill('?').join(',');

// The names of some tokens by their ticker ids.
const tickerNamesQuery = (count) => `SELECT id, tick FROM index_tickers WHERE id IN (${marks(count)})`;

// What some tokens say today, by name. A name that is missing from the answer is not on the chain now.
const tokensByNameQuery = (count) => `SELECT t2.tick, t1.description
                FROM index_tickers t2
                INNER JOIN tokens t1 ON (t1.tick_id=t2.id)
                WHERE t2.tick IN (${marks(count)})`;

module.exports = { TOKEN_STEP_QUERY, tickerNamesQuery, tokensByNameQuery };
