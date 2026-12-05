// Copyright © 2025-2026 Dankest, LLC
// SPDX-License-Identifier: AGPL-3.0-or-later

import { Cable, ChartCandlestick, CircleDollarSign, Play, Vote } from 'lucide-react';

import {
    addressCell,
    amountCell,
    blockCell,
    contractCell,
    numberCell,
    textCell,
    timeCell,
    tokenCell,
} from '../../lists/cells.jsx';
import { amt, date, int } from '../../parts/format.js';

const DASH = '–';

const columns = (...definitions) => Object.freeze(definitions.map(Object.freeze));

function value(value, format = String) {
    return value === null || value === undefined || value === '' ? DASH : format(value);
}

function actionLocation(actionIndex, blockIndex) {
    const action = value(actionIndex, int);
    return blockIndex === null || blockIndex === undefined || blockIndex === ''
        ? action
        : `${action} in block ${int(blockIndex)}`;
}

function gating(feed) {
    const lists = [
        feed.allow_list === null || feed.allow_list === undefined
            ? null
            : `Allow list ${int(feed.allow_list)}`,
        feed.block_list === null || feed.block_list === undefined
            ? null
            : `Block list ${int(feed.block_list)}`,
    ].filter(Boolean);
    return lists.length > 0 ? lists.join(', ') : 'Open to everyone';
}

function betFeedHeader(feed) {
    return {
        icon: ChartCandlestick,
        title: `Betting Market ${int(feed.action_index)}`,
        sub: value(feed.feed_status),
        left: [
            { label: 'Market', value: value(feed.label) },
            { label: 'Oracle', value: value(feed.source) },
            { label: 'Wager Token', value: value(feed.tick) },
            {
                label: 'Oracle Fee',
                value: feed.fee === null || feed.fee === undefined
                    ? DASH
                    : `${feed.fee}% of the pot`,
            },
            { label: 'Betting Closes', value: value(feed.deadline, date) },
        ],
        right: [
            { label: 'Expires', value: value(feed.expire_at, date) },
            { label: 'Minimum Stake', value: value(feed.min_amount, amt) },
            { label: 'Gating', value: gating(feed) },
            { label: 'Created', value: actionLocation(feed.action_index, feed.block_index) },
        ],
    };
}

function bindingCall(poll) {
    if (poll.callback_contract_index === null || poll.callback_contract_index === undefined) {
        return 'None';
    }
    const method = poll.callback_method ? `.${poll.callback_method}()` : '';
    return `${int(poll.callback_contract_index)}${method}`;
}

function deposit(poll) {
    if (poll.deposit_amount === null || poll.deposit_amount === undefined) return 'None';
    return poll.deposit_address
        ? `${amt(poll.deposit_amount)} held at ${poll.deposit_address}`
        : amt(poll.deposit_amount);
}

function pollHeader(poll) {
    return {
        icon: Vote,
        title: `Poll ${int(poll.action_index)}`,
        sub: poll.question === null || poll.question === undefined || poll.question === ''
            ? '(no question recorded)'
            : String(poll.question),
        left: [
            { label: 'Electorate', value: value(poll.tick) },
            { label: 'Creator', value: value(poll.source) },
            { label: 'Closes', value: value(poll.end_block, int) },
            {
                label: 'Tally Mode',
                value: [poll.tally_mode, poll.weight_mode].filter(Boolean).join(' / ') || DASH,
            },
        ],
        right: [
            { label: 'Selections Allowed', value: value(poll.max_selections, int) },
            { label: 'Binding Call', value: bindingCall(poll) },
            { label: 'Deposit', value: deposit(poll) },
            { label: 'Created', value: actionLocation(poll.action_index, poll.block_index) },
        ],
    };
}

function xcallHeader(call) {
    return {
        icon: Cable,
        title: `Cross-Chain Call ${value(call.call_id)}`,
        sub: value(call.request_status),
        left: [
            { label: 'Call ID', value: value(call.call_id) },
            { label: 'Block', value: value(call.block_index, int) },
            { label: 'Time', value: value(call.timestamp, date) },
        ],
        right: [
            { label: 'Transaction', value: value(call.tx_hash) },
            { label: 'Route', value: value(call.target_chain, (chain) => `To ${chain}`) },
            { label: 'Method', value: value(call.method) },
        ],
    };
}

function executionHeader(execution) {
    return {
        icon: Play,
        title: `Execution ${int(execution.action_index)}`,
        sub: value(execution.status),
        left: [
            { label: 'Action', value: value(execution.action_index, int) },
            { label: 'Contract', value: value(execution.contract_index, int) },
            { label: 'Caller', value: value(execution.caller) },
            { label: 'Method', value: value(execution.method_name) },
            { label: 'Parameters', value: value(execution.input_params) },
        ],
        right: [
            {
                label: 'Gas',
                value: `${value(execution.gas_used, int)} / ${value(execution.gas_limit, int)}`,
            },
            { label: 'Emissions', value: value(execution.emitted_count, int) },
            { label: 'Status', value: value(execution.status) },
            { label: 'Error', value: value(execution.error_message) },
        ],
    };
}

export const configs = Object.freeze([
    Object.freeze({
        type: 'bet_feed',
        endpoint: 'betFeed',
        params: (query) => ({ QUERY: query }),
        header: betFeedHeader,
        tabs: Object.freeze([
            Object.freeze({
                key: 'bets',
                label: 'Bets',
                icon: CircleDollarSign,
                endpoint: 'feedBets',
                columns: columns(
                    numberCell('#', 'action_index'),
                    blockCell('Block'),
                    timeCell('Time'),
                    addressCell('Bettor', 'source'),
                    numberCell('Market', 'feed_action_index'),
                    numberCell('Outcome', 'outcome'),
                    tokenCell('Token', 'tick'),
                    amountCell('Stake', 'amount'),
                    textCell('Status', 'bet_status'),
                ),
            }),
        ]),
    }),
    Object.freeze({
        type: 'poll',
        endpoint: 'poll',
        params: (query) => ({ QUERY: query }),
        header: pollHeader,
        tabs: Object.freeze([
            Object.freeze({
                key: 'ballots',
                label: 'Ballots',
                icon: Vote,
                endpoint: 'pollVotes',
                columns: columns(
                    numberCell('#', 'action_index'),
                    blockCell('Block'),
                    timeCell('Time'),
                    addressCell('Voter', 'source'),
                    numberCell('Poll', 'poll_index'),
                    numberCell('Choice', 'choice'),
                    amountCell('Share', 'share'),
                ),
            }),
        ]),
    }),
    Object.freeze({
        type: 'xcall',
        endpoint: 'xcall',
        params: (query) => ({ QUERY: query }),
        header: xcallHeader,
        tabs: Object.freeze([
            Object.freeze({
                key: 'calls',
                label: 'Cross-Chain Calls',
                icon: Cable,
                endpoint: 'xcalls',
                columns: columns(
                    numberCell('#', 'action_index'),
                    blockCell('Block'),
                    timeCell('Time'),
                    contractCell('Source Contract', 'contract_index'),
                    textCell('Target Chain', 'target_chain'),
                    contractCell('Target Contract', 'target_contract_index'),
                    textCell('Method', 'method'),
                    textCell('Status', 'request_status'),
                ),
            }),
        ]),
    }),
    Object.freeze({
        type: 'execution',
        endpoint: 'execution',
        params: (query) => ({ QUERY: query }),
        header: (data) => executionHeader(data.data?.[0] ?? {}),
        tabs: Object.freeze([
            Object.freeze({
                key: 'executions',
                label: 'Contract Executions',
                icon: Play,
                endpoint: 'executions',
                columns: columns(
                    numberCell('#', 'action_index'),
                    blockCell('Block'),
                    timeCell('Time'),
                    contractCell('Contract', 'contract_index'),
                    addressCell('Caller', 'caller'),
                    textCell('Method', 'method_name'),
                    numberCell('Gas Used', 'gas_used'),
                ),
            }),
        ]),
    }),
]);
