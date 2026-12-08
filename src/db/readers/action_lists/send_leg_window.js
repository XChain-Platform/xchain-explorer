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

function legWindow(ordinal, tick, amount, includeOrdinal = true){
    let partition = 'PARTITION BY m.action_index';
    let minimumTick = `MIN(${tick}) OVER (${partition})`;
    let maximumTick = `MAX(${tick}) OVER (${partition})`;
    let scale = `MAX(CASE WHEN INSTR(${amount}, '.') > 0 THEN LENGTH(${amount}) - INSTR(${amount}, '.') ELSE 0 END) OVER (${partition})`;
    let total = `ROUND(SUM(CAST(${amount} AS DECIMAL(65,18))) OVER (${partition}), ${scale})`;
    return `COUNT(*) OVER (${partition}) AS legs_total,
                    CASE WHEN ${minimumTick} = ${maximumTick} THEN ${decimalTextSql(total)} ELSE NULL END AS leg_total,
                    CASE WHEN ${minimumTick} = ${maximumTick} THEN 0 ELSE 1 END AS mixed_tokens,
                    ROW_NUMBER() OVER (${partition} ORDER BY ${ordinal} ASC) AS leg_rank`
        + (includeOrdinal ? `, ${ordinal} AS leg_ordinal` : '');
}

function legCap(config){
    let all = config.type=='api' && config.data.query && config.data.query.legs=='all';
    return all ? '' : ` WHERE m.leg_rank <= ${SEND_LIST_LEG_LIMIT}`;
}

function buildSendQueries(options){
    let { config, sql, pageOffset, joins, legOrdinal, filterCte, filterJoin, pageWhere, order } = options;
    let pageQuery = `WITH ${filterCte}page_actions AS (
                SELECT DISTINCT m.action_index FROM ${joins}${filterJoin}
                WHERE ${pageWhere}${sql.where.offset} ORDER BY m.action_index ${sql.order}
                LIMIT ${sql.limit} OFFSET ${pageOffset}),
            ranked_sends AS (
            SELECT a4.action, m.action_index, a1.action_format, a2.address as source, a3.address as destination,
                t3.tick, m.amount, b1.block_index, b1.block_time as timestamp, t2.hash as tx_hash, t1.tx_index, m1.memo, s1.status,
                ${legWindow(legOrdinal, 't3.tick', 'm.amount')}
            FROM ${joins} INNER JOIN page_actions p ON (p.action_index=m.action_index)${filterJoin}
            WHERE ${pageWhere})
            SELECT m.action, m.action_index, m.action_format, m.source, m.destination,
                m.tick, m.amount, m.block_index, m.timestamp, m.tx_hash, m.tx_index, m.memo, m.status,
                m.legs_total, m.leg_total, m.mixed_tokens
            FROM ranked_sends m${legCap(config)}
            ORDER BY m.action_index ${sql.order}, m.leg_ordinal ${order}`;
    let filteredQuery = `SELECT m.action, m.action_index, m.action_format, m.source, m.destination,
                m.tick, m.amount, m.block_index, m.timestamp, m.tx_hash, m.tx_index, m.memo, m.status,
                m.legs_total, m.leg_total, m.mixed_tokens
            FROM (WITH filtered_sends AS (
                SELECT a4.action, m.action_index, a1.action_format, a2.address as source, a3.address as destination,
                    t3.tick, m.amount, b1.block_index, b1.block_time as timestamp, t2.hash as tx_hash, t1.tx_index, m1.memo, s1.status, ${legOrdinal} AS leg_ordinal
                FROM ${joins} WHERE ${sql.where.data}${sql.where.offset}),
            page_actions AS (SELECT DISTINCT action_index FROM filtered_sends
                ORDER BY action_index ${sql.order} LIMIT ${sql.limit} OFFSET ${pageOffset}),
            ranked_sends AS (SELECT m.*, ${legWindow('m.leg_ordinal', 'm.tick', 'm.amount', false)}
                FROM filtered_sends m INNER JOIN page_actions p ON (p.action_index=m.action_index))
            SELECT * FROM ranked_sends m${legCap(config)}) m
            ORDER BY m.action_index ${sql.order}, m.leg_ordinal ${order}`;
    return { pageQuery, filteredQuery };
}

module.exports = { buildSendQueries };
