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
 * XChain Explorer - when a dispenser that is closing closes
 *
 * A cancelled dispenser keeps selling for DISPENSER_CLOSE_DELAY seconds. It
 * closes at the end of the first block whose time is later than that, so a
 * payment confirmed in the closing block itself still buys.
 *
 * Provides one prototype part composed by src/db/readers/action_detail_io.js.
 *
 ********************************************************************/

'use strict';

const gateRegistry = require('../../../consensus/gate_registry');
const { isProtocolTimeMtpActive } = require('../../../consensus/protocol_time.js');

const DELAY_PROTOCOL_TIME_KEY =
    'dispenser_delay_protocol_time_activation.DISPENSER_DELAY_PROTOCOL_TIME_ACTIVATION';

// The block that holds the newest status of each dispenser, where that status is the cancel.
function cancelsSql(count){
    return `SELECT
                s.dispenser_action_index,
                b.block_index,
                b.block_time
            FROM
                (SELECT
                    dispenser_action_index,
                    MAX(action_index) AS action_index
                FROM
                    dispenser_statuses
                WHERE
                    dispenser_action_index IN (${new Array(count).fill('?').join(',')})
                GROUP BY dispenser_action_index) n
                INNER JOIN dispenser_statuses s ON (s.dispenser_action_index=n.dispenser_action_index
                                                    AND s.action_index=n.action_index)
                INNER JOIN index_statuses     t ON (t.id=s.status_id)
                INNER JOIN actions            a ON (a.action_index=s.action_index)
                INNER JOIN blocks             b ON (b.block_index=a.block_index)
            WHERE
                t.status='cancelling'`;
}

function isClosing(row){
    return String(row.status) === 'valid'
        && String(row.current_status ?? row.state?.status ?? '') === 'cancelling';
}

// The block times the delay counts from: the stamp itself, or the median of the blocks
// before it where the network counts by that.
async function startTimes(db, config, cancels){
    const resolved = await db.resolveCoinNetwork(config);
    if(!resolved) return new Map();
    const stamps = new Map(cancels.map((row) => [Number(row.block_index), Number(row.block_time)]));
    if(!isProtocolTimeMtpActive(resolved.network)) return stamps;
    const tip = await db.getMaxBlockIndex(config);
    return gateRegistry.activeAt(DELAY_PROTOCOL_TIME_KEY, resolved.network, resolved.coin, tip, null)
        ? db.getProtocolTimesForBlocks(config, [...stamps.keys()], resolved.network)
        : stamps;
}

class DispenserClosingReaders {
    /**
     * When the dispensers of a page that are closing close, in seconds of block time.
     *
     * @param   {Object} config request config (carries the coin/pool)
     * @param   {Array}  rows   dispenser rows with their lifecycle resolved
     * @returns {Object} map keyed by String(action_index) -> { since, closes_after },
     *                   holding only the dispensers that are closing
     */
    async getDispenserClosingBatch(config, rows){
        const result = {};
        const indexes = [...new Set((rows || []).filter(isClosing).map((row) => String(row.action_index)))];
        if(!indexes.length) return result;
        const cancels = (await this.doQuery(config, cancelsSql(indexes.length), indexes)) || [];
        if(!cancels.length) return result;
        const delay  = Number((await this.configInfo.getConfig())['DISPENSER_CLOSE_DELAY']);
        const starts = await startTimes(this, config, cancels);
        for(const row of cancels){
            const since = starts.get(Number(row.block_index));
            if(Number.isFinite(since))
                result[String(row.dispenser_action_index)] = { since, closes_after: since + delay };
        }
        return result;
    }
}

module.exports = DispenserClosingReaders.prototype;
