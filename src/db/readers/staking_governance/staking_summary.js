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
 * XChain Explorer - validator set and staking totals
 *
 * The summary folds indexer-maintained counters and bounded index seeks.
 * It never groups a source ledger or reads one row per signing key.
 *
 * One part of src/db/readers/staking_governance.js. Authored as a class
 * body whose prototype is exported, like every other family under src/db/.
 *
 ********************************************************************/

'use strict';

const { statsReadiness } = require('../../stats_read_model.js');
const { readStatsCounts } = require('../../stats_counts.js');
const { capabilityOn } = require('./capability_on.js');

const DAY_SECONDS = 86400;
const WEEK_SECONDS = 7 * DAY_SECONDS;

function numberValue(value){
    return Number(value === null || value === undefined ? 0 : value);
}

function nullableNumber(value){
    return value === null || value === undefined ? null : Number(value);
}

function sumAmounts(db, values){
    let total = '0';
    for(const value of values) total = db.util.bcadd(total, value || '0', 18);
    return db.util.bcformat(total, 8);
}

function monthKeys(tipTime){
    const tip = new Date(numberValue(tipTime) * 1000);
    const year = tip.getUTCFullYear();
    const month = tip.getUTCMonth();
    return Array.from({ length: 12 }, (unused, index) => {
        const startTime = Date.UTC(year, month - 11 + index, 1) / 1000;
        const start = new Date(startTime * 1000);
        return {
            month: String(start.getUTCFullYear()).padStart(4, '0') + '-' +
                String(start.getUTCMonth() + 1).padStart(2, '0'),
            start_time: startTime
        };
    });
}

async function readTip(db, config){
    const rows = await db.doQuery(config,
        `SELECT b.block_index AS tip, b.block_time AS tip_time
            FROM blocks b
            ORDER BY b.block_index DESC LIMIT 1`) || [];
    return rows.length ? {
        tip: numberValue(rows[0].tip),
        time: numberValue(rows[0].tip_time)
    } : { tip: 0, time: 0 };
}

function counterRequest(months){
    return {
        scopes: [
            'stake_rows', 'stake_amount', 'stake_status', 'stake_version', 'attest',
            'stake_key_valid', 'stake_key_active', 'unstake_rows', 'unstake_amount'
        ],
        pairs: [
            { scope: 'total', bucket: 'stake_signing_keys' },
            { scope: 'total', bucket: 'stake_active_signing_keys' },
            { scope: 'total', bucket: 'stakers' },
            { scope: 'total', bucket: 'attest_validators' }
        ],
        ranges: [
            { scope: 'stake_month', from: months[0].month },
            { scope: 'unstake_month', from: months[0].month }
        ]
    };
}

async function readQuality(db, config){
    return await db.doQuery(config,
        `(SELECT 'min' AS edge, bucket, value FROM stats_counts
            WHERE scope='attest_quality' ORDER BY bucket ASC LIMIT 1)
        UNION ALL
        (SELECT 'max' AS edge, bucket, value FROM stats_counts
            WHERE scope='attest_quality' ORDER BY bucket DESC LIMIT 1)`, []) || [];
}

async function readSeeks(db, config, tip){
    const rows = await db.doQuery(config,
        `SELECT newest.block_index AS newest_stake_block,
                newest.block_time AS newest_stake_time,
                joined.block_index AS newest_join_block,
                joined.block_time AS newest_join_time,
                (SELECT MAX(s.deactivation_block) FROM stakes s
                    WHERE s.deactivation_block <= ?) AS latest_deactivation_block,
                (SELECT MAX(a.last_updated_block) FROM attest_validator_stats a) AS last_attestation_block,
                (SELECT MIN(u.cooldown_end_block)
                    FROM unstakes u FORCE INDEX (status_cooldown)
                    INNER JOIN index_statuses us ON us.id=u.status_id
                    WHERE us.status IN ('valid','pending')
                        AND u.cooldown_end_block IS NOT NULL) AS next_release_block,
                (SELECT MAX(u.cooldown_end_block)
                    FROM unstakes u FORCE INDEX (status_cooldown)
                    INNER JOIN index_statuses us ON us.id=u.status_id
                    WHERE us.status='completed'
                        AND u.cooldown_end_block IS NOT NULL) AS latest_release_block
            FROM (SELECT 1 AS seed) seed
            LEFT JOIN (SELECT s.block_index, b.block_time
                FROM stakes s INNER JOIN blocks b ON b.block_index=s.block_index
                ORDER BY s.action_index DESC LIMIT 1) newest ON 1=1
            LEFT JOIN (SELECT s.block_index, b.block_time
                FROM stakes s INNER JOIN blocks b ON b.block_index=s.block_index
                WHERE s.version=1 ORDER BY s.action_index DESC LIMIT 1) joined ON 1=1`, [tip]) || [];
    return rows[0] || {};
}

async function readWindows(db, config, tipTime){
    const rows = await db.doQuery(config,
        `SELECT COALESCE(SUM(CASE WHEN m.block_index >= bounds.day_from THEN 1 ELSE 0 END),0) AS rows_24h,
                COALESCE(SUM(CASE WHEN m.block_index >= bounds.day_from
                    THEN CAST(m.amount AS DECIMAL(65,18)) ELSE 0 END),0) AS amount_24h,
                COUNT(*) AS rows_7d,
                COALESCE(SUM(CAST(m.amount AS DECIMAL(65,18))),0) AS amount_7d
            FROM stakes m
            INNER JOIN index_statuses st ON st.id=m.status_id
            CROSS JOIN (SELECT
                (SELECT b.block_index FROM blocks b WHERE b.block_time >= ?
                    ORDER BY b.block_time ASC, b.block_index ASC LIMIT 1) AS day_from,
                (SELECT b.block_index FROM blocks b WHERE b.block_time >= ?
                    ORDER BY b.block_time ASC, b.block_index ASC LIMIT 1) AS week_from) bounds
            WHERE m.block_index >= bounds.week_from AND st.status='valid'`,
    [tipTime - DAY_SECONDS, tipTime - WEEK_SECONDS]) || [];
    return rows[0] || {};
}

function invalidStatuses(values){
    const statuses = values.stake_status || {};
    return Object.keys(statuses).filter(status => status !== 'valid')
        .map(status => ({ status, rows: numberValue(statuses[status]) }))
        .sort((a, b) => b.rows - a.rows || a.status.localeCompare(b.status));
}

function stakeRowsSection(values){
    const validRows = ['active', 'pending', 'deactivated'].reduce((sum, state) =>
        sum + numberValue(values.stake_rows && values.stake_rows[state]), 0);
    const rows = numberValue(values.stake_rows && values.stake_rows.all);
    return {
        rows,
        valid_rows: validRows,
        invalid_rows: Math.max(0, rows - validRows),
        invalid_by_status: invalidStatuses(values)
    };
}

function newestPair(seeks, prefix){
    const block = seeks[prefix + '_block'];
    if(block === null || block === undefined) return null;
    return {
        block_index: Number(block),
        timestamp: numberValue(seeks[prefix + '_time'])
    };
}

function validSection(db, values, seeks, windows){
    const rows = values.stake_rows || {};
    const amounts = values.stake_amount || {};
    const totals = values.total || {};
    return {
        rows: ['active', 'pending', 'deactivated'].reduce((sum, state) => sum + numberValue(rows[state]), 0),
        active_rows: numberValue(rows.active),
        pending_rows: numberValue(rows.pending),
        deactivated_rows: numberValue(rows.deactivated),
        signing_keys: numberValue(totals.stake_signing_keys),
        active_signing_keys: numberValue(totals.stake_active_signing_keys),
        stakers: numberValue(totals.stakers),
        active_stake: sumAmounts(db, [amounts.active]),
        valid_stake: sumAmounts(db, [amounts.active, amounts.pending, amounts.deactivated]),
        new_stake_rows: numberValue(values.stake_version && values.stake_version['1']),
        top_up_rows: numberValue(values.stake_version && values.stake_version['2']),
        latest_deactivation_block: nullableNumber(seeks.latest_deactivation_block),
        newest_stake: newestPair(seeks, 'newest_stake'),
        newest_join: newestPair(seeks, 'newest_join'),
        last_24h: { rows: numberValue(windows.rows_24h), amount: sumAmounts(db, [windows.amount_24h]) },
        last_7d: { rows: numberValue(windows.rows_7d), amount: sumAmounts(db, [windows.amount_7d]) }
    };
}

function qualityValue(db, quality, edge){
    const row = quality.find(item => item.edge === edge);
    return row ? db.util.bcformat(row.bucket, 4) : null;
}

function attestationSection(db, values, quality, seeks){
    const attest = values.attest || {};
    const validators = values.total && values.total.attest_validators;
    if(numberValue(validators) === 0 && Object.keys(attest).length === 0) return null;
    return {
        validators: numberValue(validators),
        fulfilled: numberValue(attest.fulfilled),
        missed: numberValue(attest.missed),
        slashed: numberValue(attest.slashed),
        last_updated_block: nullableNumber(seeks.last_attestation_block),
        quality_min: qualityValue(db, quality, 'min'),
        quality_max: qualityValue(db, quality, 'max')
    };
}

function unstakeClass(status){
    if(status === 'completed') return 'completed';
    if(status === 'valid' || status === 'pending') return 'cooling';
    if(status.startsWith('invalid')) return 'invalid';
    return 'other';
}

function unstakeGroups(values){
    const rows = values.unstake_rows || {};
    const amounts = values.unstake_amount || {};
    const groups = {
        completed: { rows: 0, amounts: [] }, cooling: { rows: 0, amounts: [] },
        invalid: { rows: 0, amounts: [] }, other: { rows: 0, amounts: [] }
    };
    for(const [status, value] of Object.entries(rows))
        groups[unstakeClass(status)].rows += numberValue(value);
    for(const [status, value] of Object.entries(amounts))
        groups[unstakeClass(status)].amounts.push(value);
    return groups;
}

function unstakeSection(db, values, seeks){
    const groups = unstakeGroups(values);
    return {
        rows: ['completed', 'cooling', 'invalid', 'other'].reduce((sum, state) =>
            sum + groups[state].rows, 0),
        completed_rows: groups.completed.rows,
        cooling_rows: groups.cooling.rows,
        invalid_rows: groups.invalid.rows,
        other_rows: groups.other.rows,
        completed_amount: sumAmounts(db, groups.completed.amounts),
        cooling_amount: sumAmounts(db, groups.cooling.amounts),
        next_release_block: nullableNumber(seeks.next_release_block),
        latest_release_block: nullableNumber(seeks.latest_release_block)
    };
}

function seriesSection(values, months){
    const stakes = values.stake_month || {};
    const unstakes = values.unstake_month || {};
    return {
        months: months.map(item => ({
            month: item.month,
            start_time: item.start_time,
            stakes: numberValue(stakes[item.month]),
            unstakes: numberValue(unstakes[item.month])
        }))
    };
}

function stakeKeyIds(values){
    const ids = new Set();
    for(const scope of ['stake_key_valid', 'stake_key_active'])
        for(const id of Object.keys(values[scope] || {})) ids.add(id);
    return Array.from(ids).sort((a, b) => Number(a) - Number(b) || a.localeCompare(b));
}

async function readStakePubkeys(db, config, values){
    const ids = stakeKeyIds(values);
    if(ids.length === 0) return {};
    const rows = await db.doQuery(config,
        `SELECT id, pubkey FROM index_pubkeys WHERE id IN (${ids.map(() => '?').join(',')})`, ids) || [];
    const pubkeys = {};
    for(const row of rows)
        if(row && !db.util.isNull(row.pubkey)) pubkeys[String(row.id)] = String(row.pubkey).toLowerCase();
    return pubkeys;
}

function hubStatusKey(registry, pubkey){
    const entry = pubkey ? registry[pubkey] : null;
    if(!entry) return 'unregistered';
    return ['active', 'peered', 'unregistered'].includes(entry.status) ? entry.status : 'other';
}

function hubStatusCounts(values, scope, pubkeys, registry){
    const counts = { active: 0, peered: 0, unregistered: 0, other: 0 };
    for(const [id, value] of Object.entries(values[scope] || {}))
        counts[hubStatusKey(registry, pubkeys[id])] += numberValue(value);
    return counts;
}

function hubStatusSection(values, pubkeys, registry){
    if(registry === null) return null;
    return {
        rows: hubStatusCounts(values, 'stake_key_valid', pubkeys, registry),
        active_rows: hubStatusCounts(values, 'stake_key_active', pubkeys, registry)
    };
}

const CAPABILITY_ORDER = ['full_node', 'attestation', 'oracle_publish', 'cross_chain', 'price'];

function orderedCapabilities(names){
    const positions = new Map(CAPABILITY_ORDER.map((name, index) => [name, index]));
    return Array.from(names).sort((a, b) => {
        const ai = positions.has(a) ? positions.get(a) : CAPABILITY_ORDER.length;
        const bi = positions.has(b) ? positions.get(b) : CAPABILITY_ORDER.length;
        return ai - bi || a.localeCompare(b);
    });
}

function capabilitySection(caps){
    if(caps === null) return null;
    const keys = new Set();
    const capabilities = new Map();
    let qualifiedRows = 0;
    for(const row of caps){
        const key = row && row.signing_pubkey != null ? String(row.signing_pubkey).toLowerCase() : null;
        const capability = row && row.capability != null ? String(row.capability) : null;
        const qualified = capabilityOn(row);
        if(qualified) qualifiedRows += 1;
        if(key) keys.add(key);
        if(!capability) continue;
        if(!capabilities.has(capability)) capabilities.set(capability, { keys: new Set(), qualified: new Set() });
        if(key) capabilities.get(capability).keys.add(key);
        if(key && qualified) capabilities.get(capability).qualified.add(key);
    }
    const names = orderedCapabilities(capabilities.keys());
    const byCapability = names.map(capability => ({
        capability,
        keys: capabilities.get(capability).keys.size,
        qualified_keys: capabilities.get(capability).qualified.size
    }));
    const qualifiedByKey = new Map(Array.from(keys, key => [key, 0]));
    for(const group of capabilities.values())
        for(const key of group.qualified) qualifiedByKey.set(key, qualifiedByKey.get(key) + 1);
    return {
        keys: keys.size,
        rows: caps.length,
        qualified_rows: qualifiedRows,
        keys_all_qualified: names.length === 0 ? 0 :
            Array.from(qualifiedByKey.values()).filter(count => count === names.length).length,
        keys_none_qualified: Array.from(qualifiedByKey.values()).filter(count => count === 0).length,
        by_capability: byCapability
    };
}

class StakingSummaryReaders {
    async getStakingSummary(config){
        const readiness = await statsReadiness(this, config, ['staking']);
        const tip = await readTip(this, config);
        if(!readiness.ready.staking){
            return [{
                tip: tip.tip,
                stake_rows: null,
                valid: null,
                attestations: null,
                unstakes: null,
                series: null,
                hub_status: null,
                capabilities: null,
                counting: readiness.counting
            }];
        }
        const months = monthKeys(tip.time);
        const counts = await readStatsCounts(this, config, counterRequest(months));
        const quality = await readQuality(this, config);
        const seeks = await readSeeks(this, config, tip.tip);
        const windows = await readWindows(this, config, tip.time);
        const pubkeys = await readStakePubkeys(this, config, counts.values);
        const ops = this.explorer ? this.explorer.hubOperational : null;
        const caps = await this.federationCapabilityRows(config, ops);
        const registry = await this.getFederationRegistry(config, caps);
        return [{
            tip: tip.tip,
            stake_rows: stakeRowsSection(counts.values),
            valid: validSection(this, counts.values, seeks, windows),
            attestations: attestationSection(this, counts.values, quality, seeks),
            unstakes: unstakeSection(this, counts.values, seeks),
            series: seriesSection(counts.values, months),
            hub_status: hubStatusSection(counts.values, pubkeys, registry),
            capabilities: capabilitySection(caps),
            counting: readiness.counting
        }];
    }
}

module.exports = StakingSummaryReaders.prototype;
