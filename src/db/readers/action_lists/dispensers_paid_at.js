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
 * XChain Explorer - the dispensers that take payments at one address
 *
 * One address can hold thousands of dispensers. Every statement here walks
 * that address's own range of the get_address_id index, which runs in
 * action_index order, and reads the newest status of each dispenser with one
 * index step. The index is named because the optimizer may otherwise walk the
 * whole table in action_index order to reach a LIMIT.
 *
 * Provides one prototype part composed by src/db/readers/action_lists.js.
 *
 ********************************************************************/

'use strict';

const coins = require('../../../coins');

const ACCEPTED_MAX = 1000;
const NATIVE       = 'coin';

const FROM_SQL  = 'FROM dispensers m FORCE INDEX (get_address_id)';
const VALID_SQL = `(SELECT vs.id FROM index_statuses vs WHERE vs.status='valid')`;
const PAID_AT_SQL = `m.get_address_id=? AND m.get_coin_id=(SELECT gc.id FROM index_coins gc WHERE gc.coin=?)`;

// The dispensers settlement matches: created valid, newest status open or cancelling.
const OPEN_SQL = ` AND m.status_id=${VALID_SQL} AND (
            SELECT ns.status FROM dispenser_statuses nx
                INNER JOIN index_statuses ns ON (ns.id=nx.status_id)
            WHERE nx.dispenser_action_index=m.action_index
            ORDER BY nx.action_index DESC LIMIT 1
        ) IN ('open','cancelling')`;

const decimal = (column) => `CAST(${column} AS DECIMAL(65,18))`;

const LEFT_SQL = `(COALESCE(${decimal('m.give_escrow')}, 0)
            + (SELECT COALESCE(SUM(${decimal('le.give_escrow')}), 0) FROM dispenser_edits le
                WHERE le.dispenser_action_index=m.action_index AND le.status_id=${VALID_SQL})
            - (SELECT COALESCE(SUM(${decimal('lp.give_amount')}), 0) FROM dispenses lp
                WHERE lp.dispenser_action_index=m.action_index AND lp.status_id=${VALID_SQL}))`;

// A price in another currency has no fixed amount to compare, so it sorts last.
const ORDER_SQL = {
    oldest: 'm.action_index ASC',
    newest: 'm.action_index DESC',
    price:  `(m.fiat_id IS NOT NULL OR m.get_amount IS NULL) ASC, ${decimal('m.get_amount')} ASC, m.action_index ASC`,
    left:   `CASE WHEN m.give_ownership=1 THEN 1
            ELSE FLOOR(${LEFT_SQL} / NULLIF(${decimal('m.give_amount')}, 0)) END DESC, m.action_index ASC`
};

const EXACT_TICK_SQL = 'SELECT t.id FROM index_tickers t WHERE t.tick=? LIMIT 1';
const FOLDED_TICK_SQL = `SELECT t.id ${FROM_SQL}
        INNER JOIN index_tickers t ON (t.id=m.get_tick_id)
        WHERE m.get_address_id=? AND LOWER(t.tick)=LOWER(?) LIMIT 1`;

// An unknown precision, or two token records that disagree, answers null.
const ACCEPTED_SQL = `SELECT a.tick_id, t.tick, a.dispensers,
            (SELECT CASE WHEN COUNT(DISTINCT k.decimals)=1 AND COUNT(k.decimals)=COUNT(*) THEN MIN(k.decimals) END
                FROM tokens k WHERE k.tick_id=a.tick_id) AS decimals
        FROM (SELECT m.get_tick_id AS tick_id, COUNT(*) AS dispensers
                ${FROM_SQL} WHERE ${PAID_AT_SQL}${OPEN_SQL} GROUP BY m.get_tick_id) a
            LEFT JOIN index_tickers t ON (t.id=a.tick_id)
        ORDER BY (a.tick_id IS NULL) DESC, a.dispensers DESC, t.tick ASC
        LIMIT ${ACCEPTED_MAX}`;
const ACCEPTED_TOTALS_SQL = `SELECT COUNT(DISTINCT m.get_tick_id) + COALESCE(MAX(m.get_tick_id IS NULL), 0) AS total,
            COUNT(DISTINCT m.give_tick_id) AS sells
        ${FROM_SQL} WHERE ${PAID_AT_SQL}${OPEN_SQL}`;

async function laneArgs(db, config){
    const id = await db.getAddressId(config, config.data.search);
    return [id === null ? null : Number(id), (db.baseCoin && db.baseCoin[config.coin]) || config.coin];
}

// Looks the exact name up first, then any spelling among the tokens accepted
// at this address. Id 0 names no token, so an unknown name matches nothing.
async function acceptedTickId(db, config, addressId, name){
    const exact = await db.doQuery(config, EXACT_TICK_SQL, [name]);
    if(exact && exact.length) return Number(exact[0].id);
    const folded = await db.doQuery(config, FOLDED_TICK_SQL, [addressId, name]);
    return folded && folded.length ? Number(folded[0].id) : 0;
}

class PaidAtDispenserReaders {
    /**
     * The page plan of the dispensers paid at one address.
     *
     * @param {object} config request config whose query passed paidAtRefusal
     * @param {string} rowsHead the list's own SELECT, ending at WHERE
     * @returns {Promise<Array>} [query, args, count, page] as getData runs them
     */
    async getPaidAtPage(config, rowsHead){
        const { sql, query } = config.data;
        const args = await laneArgs(this, config);
        let joins = '';
        let where = PAID_AT_SQL + (query.open === '1' ? OPEN_SQL : '');
        if(query.accepts === NATIVE){
            where += ' AND m.get_tick_id IS NULL';
        } else if(query.accepts !== undefined){
            where += ' AND m.get_tick_id=?';
            args.push(await acceptedTickId(this, config, args[0], query.accepts));
        }
        if(query.sells !== undefined){
            joins  = ' INNER JOIN index_tickers st ON (st.id=m.give_tick_id)';
            where += ' AND SUBSTR(LOWER(st.tick), 1, CHAR_LENGTH(?))=LOWER(?)';
            args.push(query.sells, query.sells);
        }
        // A named order is paged by position, so the page offers no cursor.
        if(query.order !== undefined)
            delete sql.keysetColumn;
        const order = ORDER_SQL[query.order] || 'm.action_index ' + sql.order;
        const from  = `${FROM_SQL}${joins} WHERE ${where}`;
        const ids   = `SELECT m.action_index ${from}${sql.where.offset}
                    ORDER BY ${order}
                    LIMIT ${sql.limit}`;
        const rows  = (size) => rowsHead + 'm.action_index IN (' + new Array(size).fill('?').join(',') + ')';
        return ['', args, 'SELECT count(*) as total ' + from, { ids, rows, idsOrder: true }];
    }

    /**
     * What the open dispensers paid at one address accept, with how many accept it.
     *
     * @param {object} config request config; data.search is the address
     * @returns {Promise<Array>} one body: { data, total, sells }
     */
    async getDispensersAccepted(config){
        const args = await laneArgs(this, config);
        const [rows, totals] = await Promise.all([
            this.doQuery(config, ACCEPTED_SQL, args),
            this.doQuery(config, ACCEPTED_TOTALS_SQL, args)
        ]);
        const chain = await this.resolveCoinNetwork(config);
        const native = chain ? coins.getCoinConfig(chain.coin, chain.network).decimals : null;
        const precision = (row) => row.tick_id === null ? native : row.decimals;
        const data = (rows || []).map((row) => {
            const decimals = precision(row);
            return { tick: row.tick, decimals: this.util.isNull(decimals) ? null : Number(decimals),
                dispensers: Number(row.dispensers) };
        });
        const sums = (totals && totals[0]) || {};
        return [{ data, total: Number(sums.total || 0), sells: Number(sums.sells || 0) }];
    }
}

module.exports = PaidAtDispenserReaders.prototype;
