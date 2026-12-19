/*********************************************************************
 *
 * Copyright © 2025-2026 Dankest, LLC
 * SPDX-License-Identifier: AGPL-3.0-or-later
 *
 ********************************************************************/

'use strict';

const SEND_LIST_LEG_LIMIT = 10;

function decimalTextSql(expr){
    let text = `CAST(${expr} AS CHAR)`;
    let noZeros = `REPLACE(RTRIM(REPLACE(${text}, '0', ' ')), ' ', '0')`;
    let noPoint = `REPLACE(RTRIM(REPLACE(${noZeros}, '.', ' ')), ' ', '.')`;
    return `CASE WHEN ${text} LIKE '%.%' THEN ${noPoint} ELSE ${text} END`;
}

// Per-action totals are plain GROUP BY aggregates, not partition-wide window
// aggregates: on MariaDB 10.11 those grew quadratically with an action's legs
// (1.5 s at 500 legs, 6 s at 1000, past 20 s at 2000 on TBTC), while
// ROW_NUMBER alone took 4 ms at 2000. Aggregates read each leg once.
function legTotalsSelect(tick, amount){
    let scale = `MAX(CASE WHEN INSTR(${amount}, '.') > 0 THEN LENGTH(${amount}) - INSTR(${amount}, '.') ELSE 0 END)`;
    return `COUNT(*) AS legs_total, MIN(${tick}) AS min_tick, MAX(${tick}) AS max_tick,
                    SUM(CAST(${amount} AS DECIMAL(65,18))) AS amount_sum, ${scale} AS amount_scale`;
}

function legTotalsColumns(){
    let same = 'g.min_tick = g.max_tick';
    return `g.legs_total,
                CASE WHEN ${same} THEN ${decimalTextSql('ROUND(g.amount_sum, g.amount_scale)')} ELSE NULL END AS leg_total,
                CASE WHEN ${same} THEN 0 ELSE 1 END AS mixed_tokens`;
}

// ROW_NUMBER alone is a single ordered pass per partition, so it stays a window.
function legRank(ordinal){
    return `ROW_NUMBER() OVER (PARTITION BY m.action_index ORDER BY ${ordinal} ASC) AS leg_rank`;
}

function legCap(config){
    let all = config.type=='api' && config.data.query && config.data.query.legs=='all';
    return all ? '' : ` WHERE m.leg_rank <= ${SEND_LIST_LEG_LIMIT}`;
}

const OUTPUT_COLUMNS = `m.action, m.action_index, m.action_format, m.source, m.destination,
                m.tick, m.amount, m.block_index, m.timestamp, m.tx_hash, m.tx_index, m.memo, m.status`;

function buildSendQueries(options){
    let { config, sql, pageOffset, joins, legOrdinal, filterCte, filterJoin, pageWhere, order } = options;
    let pageOffsetSql = pageOffset > 0 ? ` OFFSET ${pageOffset}` : '';
    let pageLegs = `FROM ${joins} INNER JOIN page_actions p ON (p.action_index=m.action_index)${filterJoin}
            WHERE ${pageWhere}`;
    let pageQuery = `WITH ${filterCte}page_actions AS (
                SELECT DISTINCT m.action_index FROM ${joins}${filterJoin}
                WHERE ${pageWhere}${sql.where.offset} ORDER BY m.action_index ${sql.order}
                LIMIT ${sql.limit}${pageOffsetSql}),
            leg_totals AS (
            SELECT m.action_index, ${legTotalsSelect('t3.tick', 'm.amount')}
            ${pageLegs}
            GROUP BY m.action_index),
            ranked_sends AS (
            SELECT a4.action, m.action_index, a1.action_format, a2.address as source, a3.address as destination,
                t3.tick, m.amount, b1.block_index, b1.block_time as timestamp, t2.hash as tx_hash, t1.tx_index, m1.memo, s1.status,
                ${legRank(legOrdinal)}, ${legOrdinal} AS leg_ordinal
            ${pageLegs})
            SELECT ${OUTPUT_COLUMNS},
                ${legTotalsColumns()}
            FROM ranked_sends m INNER JOIN leg_totals g ON (g.action_index=m.action_index)${legCap(config)}
            ORDER BY m.action_index ${sql.order}, m.leg_ordinal ${order}`;
    let filteredQuery = `SELECT ${OUTPUT_COLUMNS},
                m.legs_total, m.leg_total, m.mixed_tokens
            FROM (WITH filtered_sends AS (
                SELECT a4.action, m.action_index, a1.action_format, a2.address as source, a3.address as destination,
                    t3.tick, m.amount, b1.block_index, b1.block_time as timestamp, t2.hash as tx_hash, t1.tx_index, m1.memo, s1.status, ${legOrdinal} AS leg_ordinal
                FROM ${joins} WHERE ${sql.where.data}${sql.where.offset}),
            page_actions AS (SELECT DISTINCT action_index FROM filtered_sends
                ORDER BY action_index ${sql.order} LIMIT ${sql.limit}${pageOffsetSql}),
            page_legs AS (SELECT m.* FROM filtered_sends m INNER JOIN page_actions p ON (p.action_index=m.action_index)),
            leg_totals AS (SELECT m.action_index, ${legTotalsSelect('m.tick', 'm.amount')}
                FROM page_legs m GROUP BY m.action_index),
            ranked_sends AS (SELECT m.*, ${legRank('m.leg_ordinal')} FROM page_legs m)
            SELECT m.*, ${legTotalsColumns()}
                FROM ranked_sends m INNER JOIN leg_totals g ON (g.action_index=m.action_index)${legCap(config)}) m
            ORDER BY m.action_index ${sql.order}, m.leg_ordinal ${order}`;
    return { pageQuery, filteredQuery };
}

module.exports = { buildSendQueries };
