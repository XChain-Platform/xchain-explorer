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
 * XChain Explorer - block statistics
 *
 * Standalone prototype for the bounded block statistics reader.
 *
 ********************************************************************/

'use strict';

function blockPoint(row){
    return {
        block: Number(row.block_index),
        time: Number(row.block_time === null ? 0 : row.block_time)
    };
}

function blockStatsBody(config, rows){
    const tip = rows.length ? blockPoint(rows[0]) : { block: 0, time: 0 };
    const oldest = rows.length > 1 ? blockPoint(rows[rows.length - 1]) : tip;
    const blocks = rows.length > 1 ? tip.block - oldest.block : 0;
    const span = tip.time - oldest.time;
    const average = rows.length > 1 && blocks !== 0 && oldest.time !== 0
        && tip.time !== 0 && span > 0
        ? Math.round((span / blocks) * 10) / 10
        : null;
    return {
        coin: config.coin,
        tip,
        window: {
            blocks,
            from_block: oldest.block,
            to_block: tip.block,
            from_time: oldest.time,
            to_time: tip.time
        },
        avg_block_seconds: average
    };
}

const EntityBlockStatsReaders = class {
    // One index walk reads at most 101 rows. No in-process cache is needed;
    // the HTTP tip cache class covers this bounded result.
    async getBlockStats(config){
        const rows = await this.doQuery(config,
            `SELECT b1.block_index, b1.block_time
                FROM blocks b1
                ORDER BY b1.block_index DESC
                LIMIT 101`, []) || [];
        return [blockStatsBody(config, rows)];
    }
};

module.exports = EntityBlockStatsReaders.prototype;
