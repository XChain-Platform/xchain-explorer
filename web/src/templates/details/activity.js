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
import { createElement, Fragment } from 'react';
import { fieldText } from '../../links/FieldLink.jsx';
import { amt, date, int } from '../../parts/format.js';

const DASH = '–';

const linked = (name, record, coin, words) => fieldText(name, record, coin, words) ?? DASH;

// Sets words and links side by side.
const line = (...parts) => createElement(Fragment, null, ...parts);

const columns = (...definitions) => Object.freeze(definitions.map(Object.freeze));

function value(value, format = String) {
    return value === null || value === undefined || value === '' ? DASH : format(value);
}

function actionLocation(record, coin) {
    const action = linked('action_index', record, coin, int);
    const block = fieldText('block_index', record, coin, int);
    return block === null ? action : line(action, ' in block ', block);
}

function gating(feed, coin) {
    const allow = fieldText('allow_list', feed, coin, int);
    const block = fieldText('block_list', feed, coin, int);
    if (allow === null && block === null) return 'Open to everyone';
    return line(
        allow === null ? null : line('Allow list ', allow),
        allow !== null && block !== null ? ', ' : null,
        block === null ? null : line('Block list ', block),
    );
}

function betFeedHeader(feed, coin) {
    return {
        icon: ChartCandlestick,
        title: `Betting Market ${int(feed.action_index)}`,
        sub: value(feed.feed_status),
        left: [
            { label: 'Market', value: value(feed.label) },
            { label: 'Oracle', value: linked('source', feed, coin) },
            { label: 'Wager Token', value: linked('tick', feed, coin) },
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
            { label: 'Gating', value: gating(feed, coin) },
            { label: 'Created', value: actionLocation(feed, coin) },
        ],
    };
}

function bindingCall(poll, coin) {
    if (poll.callback_contract_index === null || poll.callback_contract_index === undefined) {
        return 'None';
    }
    const method = poll.callback_method ? `.${poll.callback_method}()` : '';
    return line(fieldText('callback_contract_index', poll, coin, int), method);
}

function deposit(poll, coin) {
    if (poll.deposit_amount === null || poll.deposit_amount === undefined) return 'None';
    return poll.deposit_address
        ? line(`${amt(poll.deposit_amount)} held at `, fieldText('deposit_address', poll, coin))
        : amt(poll.deposit_amount);
}

function pollHeader(poll, coin) {
    return {
        icon: Vote,
        title: `Poll ${int(poll.action_index)}`,
        sub: poll.question === null || poll.question === undefined || poll.question === ''
            ? '(no question recorded)'
            : String(poll.question),
        left: [
            { label: 'Electorate', value: linked('tick', poll, coin) },
            { label: 'Creator', value: linked('source', poll, coin) },
            { label: 'Closes', value: linked('end_block', poll, coin, int) },
            {
                label: 'Tally Mode',
                value: [poll.tally_mode, poll.weight_mode].filter(Boolean).join(' / ') || DASH,
            },
        ],
        right: [
            { label: 'Selections Allowed', value: value(poll.max_selections, int) },
            { label: 'Binding Call', value: bindingCall(poll, coin) },
            { label: 'Deposit', value: deposit(poll, coin) },
            { label: 'Created', value: actionLocation(poll, coin) },
        ],
    };
}

function xcallHeader(call, coin) {
    return {
        icon: Cable,
        title: `Cross-Chain Call ${value(call.call_id)}`,
        sub: value(call.request_status),
        left: [
            { label: 'Call ID', value: value(call.call_id) },
            { label: 'Block', value: linked('block_index', call, coin, int) },
            { label: 'Time', value: value(call.timestamp, date) },
        ],
        right: [
            { label: 'Transaction', value: linked('tx_hash', call, coin) },
            { label: 'Route', value: value(call.target_chain, (chain) => `To ${chain}`) },
            { label: 'Method', value: value(call.method) },
        ],
    };
}

function executionHeader(execution, coin) {
    return {
        icon: Play,
        title: `Execution ${int(execution.action_index)}`,
        sub: value(execution.status),
        left: [
            { label: 'Action', value: linked('action_index', execution, coin, int) },
            { label: 'Contract', value: linked('contract_index', execution, coin, int) },
            { label: 'Caller', value: linked('caller', execution, coin) },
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
        tabs: Object.freeze([]),
    }),
    Object.freeze({
        type: 'execution',
        endpoint: 'execution',
        params: (query) => ({ QUERY: query }),
        header: (data, coin) => executionHeader(data.data?.[0] ?? {}, coin),
        tabs: Object.freeze([
            Object.freeze({
                key: 'executions',
                label: 'Contract Executions',
                icon: Play,
                endpoint: 'contractExecutions',
                params: ({ COIN }, execution) => ({
                    COIN,
                    QUERY: execution?.data?.[0]?.contract,
                }),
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
