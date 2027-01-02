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
 * XChain Explorer - the LINKs of one token
 *
 * A LINK names two actions by chain and action index, never a ticker. It
 * belongs to a token when either side is, on this chain, an ISSUE of exactly
 * that token: the rule the indexer files a token's linked FILEs by. An action
 * index repeats across chains, so each side is matched together with its coin.
 *
 * Plain functions with no query of their own: the list and its page boundary
 * both take the predicate from here, so the two cannot select different rows.
 *
 ********************************************************************/

'use strict';

const LINK_COIN_SQL = '(SELECT lc.id FROM index_coins lc WHERE lc.coin=?)';

// Reads the token's ISSUEs first, then the links on each, so the work follows
// the token and not the size of the links table. The UNION sits in a derived
// table because MariaDB runs a bare IN over a UNION once per row.
function linkTokenIdSetSql(tickIdSql){
    const side = (n) => `SELECT STRAIGHT_JOIN lx.action_index FROM issues li
                INNER JOIN links lx ON (lx.coin${n}_action_index=li.action_index)
                WHERE li.tick_id=${tickIdSql} AND lx.coin${n}_id=${LINK_COIN_SQL}`;
    return ` AND m.action_index IN (SELECT lu.action_index FROM (
            ${side(1)}
            UNION
            ${side(2)}
        ) lu)`;
}

const LINK_TOKEN_SQL          = linkTokenIdSetSql('(SELECT lt.id FROM index_tickers lt WHERE lt.tick=?)');
const LINK_TOKEN_BOUNDARY_SQL = linkTokenIdSetSql('?');

// The coin a LINK names this chain by: TBTC and RBTC links say BTC.
function chainCoin(db, config){
    return (db.baseCoin && db.baseCoin[config.coin]) || config.coin;
}

// The binds of either form: the ticker (or its id) and the chain's coin, per side.
function linkTokenArgs(token, coin){
    return [token, coin, token, coin];
}

module.exports = { LINK_TOKEN_SQL, LINK_TOKEN_BOUNDARY_SQL, linkTokenArgs, chainCoin };
