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
 * XChain Explorer - governance landing stats reader
 *
 * Provides one prototype part composed by src/db/readers/polls_bets.js.
 *
 ********************************************************************/

'use strict';

const { indexPresent } = require('../../schema_probe.js');
const { statsReadiness } = require('../../stats_read_model.js');
const { readStatsCounts } = require('../../stats_counts.js');

const LATEST_POLL_SQL = `SELECT m.action_index AS poll_index, m.block_index, b1.block_time AS timestamp, a2.address AS source, pt.tick, m.tick_id, m.question, m.options, m.poll_status, m.winning_option, m.fail_reason, m.decided_early, m.weight_mode, m.tally_mode, m.total_weight, m.total_voters, m.min_voters, m.min_voters_met, m.quorum, m.quorum_met, m.end_block, m.effective_close_block, m.resolved_block, m.finalized_action_index, bf.block_time AS resolved_time FROM polls m INNER JOIN actions a1 ON (a1.action_index=m.action_index) INNER JOIN blocks b1 ON (b1.block_index=a1.block_index) LEFT JOIN transactions t1 ON (t1.tx_index=a1.tx_index) LEFT JOIN index_addresses a2 ON (a2.id=COALESCE(a1.source_id, t1.source_id)) LEFT JOIN index_tickers pt ON (pt.id=m.tick_id) LEFT JOIN blocks bf ON (bf.block_index=m.resolved_block) WHERE m.resolved_block IS NOT NULL ORDER BY m.resolved_block DESC, m.action_index DESC LIMIT 1`;

const LAST_7D_SQL = `SELECT COUNT(DISTINCT v.action_index) AS last_7d FROM votes v WHERE v.block_index >= (SELECT b.block_index FROM blocks b WHERE b.block_time >= (SELECT t.block_time FROM blocks t ORDER BY t.block_index DESC LIMIT 1) - 604800 ORDER BY b.block_time ASC, b.block_index ASC LIMIT 1)`;

const RESULTS_SQL = `SELECT m.option_index, m.total_weight, m.voter_count FROM poll_results m WHERE m.poll_index=? ORDER BY m.option_index ASC`;

const BALLOTS_SQL = `SELECT m.action_index, m.choice, m.block_index, b1.block_time AS timestamp, a2.address, EXISTS (SELECT 1 FROM votes e WHERE e.poll_index=m.poll_index AND e.voter_address_id=m.voter_address_id AND e.action_index < m.action_index) AS replaced FROM votes m INNER JOIN blocks b1 ON (b1.block_index=m.block_index) LEFT JOIN index_addresses a2 ON (a2.id=m.voter_address_id) WHERE m.poll_index=? ORDER BY m.action_index DESC, m.choice ASC LIMIT 101`;

const DELEGATIONS_SQL = `SELECT m.action_index, m.block_index, b1.block_time AS timestamp, da.address, dg.address AS delegate FROM vote_delegations m INNER JOIN blocks b1 ON (b1.block_index=m.block_index) LEFT JOIN index_addresses da ON (da.id=m.delegator_address_id) LEFT JOIN index_addresses dg ON (dg.id=m.delegate_address_id) WHERE m.tick_id=? AND m.action_index > ? AND m.action_index <= ? ORDER BY m.action_index DESC LIMIT 11`;

function numberOrNull(value){
    return value === null || value === undefined ? null : Number(value);
}

function decimalOrNull(value){
    return value === null || value === undefined ? null : String(value);
}

function parseOptions(value){
    try {
        const options = JSON.parse(value);
        return Array.isArray(options) ? options : [];
    } catch(e){
        return [];
    }
}

function countValue(values, scope, bucket){
    return Number((values[scope] && values[scope][bucket]) || 0);
}

function pollCounts(values){
    const polls = {
        total: 0,
        open: countValue(values, 'gov', 'polls_open'),
        finalized: countValue(values, 'gov', 'polls_finalized'),
        failed_quorum: countValue(values, 'gov', 'polls_failed_quorum'),
        refused: countValue(values, 'gov', 'polls_refused')
    };
    polls.total = polls.open + polls.finalized + polls.failed_quorum + polls.refused;
    return polls;
}

function event(kind, row, extras = {}){
    return {
        kind,
        action_index: numberOrNull(row.action_index),
        block_index: numberOrNull(row.block_index),
        timestamp: numberOrNull(row.timestamp),
        address: row.address === undefined ? null : row.address,
        delegate: null,
        choices: [],
        replaced: false,
        ...extras
    };
}

function ballotEvents(rows){
    const grouped = new Map();
    for(const row of rows){
        const actionIndex = Number(row.action_index);
        if(!grouped.has(actionIndex)) grouped.set(actionIndex, event('ballot', row, {
            choices: [], replaced: Boolean(Number(row.replaced))
        }));
        grouped.get(actionIndex).choices.push(Number(row.choice));
    }
    const ballots = Array.from(grouped.values());
    for(const ballot of ballots) ballot.choices.sort((left, right) => left - right);
    if(rows.length === 101){
        const oldest = Math.min(...ballots.map(ballot => ballot.action_index));
        return ballots.filter(ballot => ballot.action_index !== oldest);
    }
    return ballots;
}

function delegationEvents(rows){
    return rows.map(row => event('delegation', row, { delegate: row.delegate }));
}

function buildTimeline(poll, ballotRows, delegationRows){
    const merged = ballotEvents(ballotRows).concat(delegationEvents(delegationRows));
    merged.sort((left, right) => right.action_index - left.action_index);
    const recent = merged.slice(0, 10).sort((left, right) => left.action_index - right.action_index);
    const truncated = ballotRows.length === 101 || delegationRows.length === 11 || merged.length > 10;
    const opened = event('opened', {
        action_index: poll.poll_index, block_index: poll.block_index,
        timestamp: poll.timestamp, address: poll.source
    });
    const closed = event(poll.poll_status === 'failed_quorum' ? 'failed' : 'finalized', {
        action_index: poll.finalized_action_index, block_index: poll.resolved_block,
        timestamp: poll.resolved_time, address: null
    });
    return { timeline: [opened].concat(recent, [closed]), truncated };
}

function resultRows(rows){
    return rows.map(row => ({
        option_index: Number(row.option_index),
        total_weight: decimalOrNull(row.total_weight),
        voter_count: Number(row.voter_count)
    }));
}

function latestPoll(poll, values, ready, results, ballotRows, delegationRows){
    const timeline = buildTimeline(poll, ballotRows, delegationRows);
    return {
        poll_index: Number(poll.poll_index), tick: poll.tick, question: poll.question,
        source: poll.source, options: parseOptions(poll.options), poll_status: poll.poll_status,
        winning_option: numberOrNull(poll.winning_option), fail_reason: poll.fail_reason,
        decided_early: Boolean(Number(poll.decided_early)), weight_mode: poll.weight_mode,
        tally_mode: poll.tally_mode, total_weight: decimalOrNull(poll.total_weight),
        total_voters: Number(poll.total_voters), min_voters: Number(poll.min_voters),
        min_voters_met: Boolean(Number(poll.min_voters_met)), quorum: decimalOrNull(poll.quorum),
        quorum_met: Boolean(Number(poll.quorum_met)), block_index: Number(poll.block_index),
        timestamp: Number(poll.timestamp), end_block: Number(poll.end_block),
        close_block: Number(poll.effective_close_block ?? poll.end_block),
        resolved_block: Number(poll.resolved_block), resolved_time: Number(poll.resolved_time),
        delegations_active: ready ? countValue(values, 'gov_delegations', String(poll.tick_id)) : null,
        results: resultRows(results), timeline: timeline.timeline,
        timeline_truncated: timeline.truncated
    };
}

async function readCounts(db, config, ready, poll){
    if(!ready) return { values: {} };
    const pairs = poll ? [{ scope: 'gov_delegations', bucket: String(poll.tick_id) }] : [];
    return await readStatsCounts(db, config, { scopes: ['gov'], pairs });
}

async function readLast7d(db, config){
    if(!(await indexPresent(db, config, 'blocks', ['block_time', 'block_index']))) return null;
    const rows = await db.doQuery(config, LAST_7D_SQL, []) || [];
    return Number(rows[0] ? rows[0].last_7d : 0);
}

async function readPollParts(db, config, poll){
    if(!poll) return { results: [], ballots: [], delegations: [] };
    const pollIndex = Number(poll.poll_index);
    const results = await db.doQuery(config, RESULTS_SQL, [pollIndex]) || [];
    const ballots = await db.doQuery(config, BALLOTS_SQL, [pollIndex]) || [];
    const args = [Number(poll.tick_id), pollIndex, Number(poll.finalized_action_index)];
    const delegations = await db.doQuery(config, DELEGATIONS_SQL, args) || [];
    return { results, ballots, delegations };
}

class GovernanceStatsReaders {

    async getGovernanceStats(config){
        const readiness = await statsReadiness(this, config, ['governance']);
        const counting = readiness.counting.slice();
        const ready = counting.length === 0;
        const pollRows = await this.doQuery(config, LATEST_POLL_SQL, []) || [];
        const poll = pollRows[0] || null;
        const counts = await readCounts(this, config, ready, poll);
        const last7d = await readLast7d(this, config);
        const parts = await readPollParts(this, config, poll);
        const latest = poll ? latestPoll(poll, counts.values, ready,
            parts.results, parts.ballots, parts.delegations) : null;
        const body = {
            coin: config.coin,
            counts_ready: ready,
            polls: ready ? pollCounts(counts.values) : null,
            ballots: {
                total: ready ? countValue(counts.values, 'gov', 'ballots') : null,
                last_7d: last7d
            },
            latest,
            counting
        };
        return [body];
    }
}

module.exports = GovernanceStatsReaders.prototype;
