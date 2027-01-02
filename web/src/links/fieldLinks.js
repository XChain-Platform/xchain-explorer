// Copyright (c) 2025-2026 Dankest, LLC
// Based on XChain Platform by Dankest, LLC - https://dankest.llc
//
// SPDX-License-Identifier: AGPL-3.0-or-later
//
// This file is part of XChain Platform. Licensed under the GNU Affero
// General Public License v3.0 or later; see LICENSE.md. A commercial
// license (without AGPL source-disclosure terms) is available -
// contact legal@dankest.llc.

import { baseOf, CHAINS, coinOnChain } from '../api/networks.js';
import { addressPage, contractHref } from '../lists/addressHref.js';

const kinds = (kind, names, rest = {}) => Object.fromEntries(
    names.map((name) => [name, Object.freeze({ kind, ...rest })]),
);

// What each field of an action names, and where its chain stands:
// chain: the field that names the chain, on: a fixed chain, planned: can lie in the future.
// A field without a chain is on the chain of the page.
export const FIELDS = Object.freeze({
    ...kinds('address', [
        'source', 'destination', 'address', 'owner', 'caller', 'submitter', 'transfer', 'transfer_supply',
        'slash_destination', 'fee_payer', 'deposit_address', 'delegator', 'delegate', 'delegate_to',
        'staking_source', 'cancelled_by', 'payer_address', 'payee_address', 'bound_by',
    ]),
    ...kinds('address', ['get_address', 'oracle_address', 'dispenser_address'], { chain: 'get_coin' }),
    ...kinds('address', ['dest_address'], { chain: 'dest_chain' }),
    ...kinds('address', ['src_address'], { chain: 'src_chain' }),
    ...kinds('address', ['source_address'], { chain: 'source_chain' }),
    ...kinds('address', ['a_payout_addr'], { chain: 'a_chain' }),
    ...kinds('address', ['b_payout_addr'], { chain: 'b_chain' }),

    ...kinds('token', [
        'tick', 'callback_tick', 'dividend_tick', 'gate_ticker', 'delegation_tick', 'fee_tick',
    ]),
    ...kinds('token', ['give_tick'], { chain: 'give_coin' }),
    ...kinds('token', ['get_tick'], { chain: 'get_coin' }),
    ...kinds('token', ['a_tick'], { chain: 'a_chain' }),
    ...kinds('token', ['b_tick'], { chain: 'b_chain' }),

    ...kinds('block', [
        'block_index', 'block', 'resolved_block', 'settled_block', 'closed_block', 'terminal_block',
        'callback_block_index', 'request_block_index', 'response_block_index', 'target_height', 'epoch_height',
    ]),
    ...kinds('block', [
        'activation_block', 'deactivation_block', 'revocation_deactivation_block', 'cooldown_end_block',
        'end_block', 'effective_close_block', 'deadline_block', 'expire_block_index', 'resume_block',
        'mint_start_block', 'mint_stop_block', 'callback_block',
    ], { planned: true }),
    ...kinds('block', ['snapshot_block', 'btc_block_height', 'batch_btc_block_height', 'qualified_at_block'], { on: 'BTC' }),
    ...kinds('block', ['block_index_doge'], { on: 'DOGE' }),
    ...kinds('block', ['anchored_block_index'], { chain: 'chain' }),
    ...kinds('block', ['reference_block'], { chain: 'reference_chain' }),
    ...kinds('block', ['execution_block_index'], { chain: 'target_chain' }),
    ...kinds('block', ['origin_block'], { chain: ['origin_chain', 'home_chain'] }),

    ...kinds('action', [
        'action_index', 'list_action_index', 'broadcast_action_index', 'order_action_index',
        'swap_action_index', 'dispenser_action_index', 'obligation_action_index', 'feed_action_index',
        'feed_ref', 'poll_ref', 'poll_index', 'local_action_index', 'callback_action_index',
        'callback_execute_action_index', 'execute_action_index', 'request_action_index',
        'parent_batch_action_index', 'manifest_action_index', 'assembler_action_index',
        'finalized_action_index', 'membership_action_index', 'bet_action_index', 'execution_index', 'stake_action_index',
        'allow_list', 'block_list', 'edit_allow_list', 'edit_block_list',
        'created_allow_list', 'created_block_list',
    ]),
    ...kinds('action', ['coin1_action_index'], { chain: 'coin1' }),
    ...kinds('action', ['coin2_action_index'], { chain: 'coin2' }),
    ...kinds('action', ['give_action_index'], { chain: 'give_coin' }),
    ...kinds('action', ['get_action_index'], { chain: 'get_coin' }),
    ...kinds('action', ['a_action_index'], { chain: 'a_chain' }),
    ...kinds('action', ['b_action_index'], { chain: 'b_chain' }),
    ...kinds('action', ['origin_action_index'], { chain: 'origin_chain' }),
    ...kinds('action', ['src_action_index'], { chain: 'src_chain' }),
    ...kinds('action', ['home_list_index'], { chain: 'home_chain' }),
    ...kinds('action', ['batch_action_index'], { on: 'DOGE' }),

    ...kinds('contract', [
        'contract_index', 'callback_contract_index', 'deployed_contract_index', 'controller',
    ]),
    ...kinds('contract', ['target_contract_index'], { chain: 'target_chain' }),

    ...kinds('hash', ['tx_hash', 'txid']),
    ...kinds('hash', ['anchor_txid'], { on: 'DOGE' }),
});

// Fields that mean something else in one kind of action, or in one part of it.
const IN_ACTION = Object.freeze({
    DISPENSE: {
        source: { kind: 'address', chain: 'get_coin' },
        destination: { kind: 'address', chain: 'get_coin' },
    },
    // A merged list names the chain of the row in coin, and keeps the field in own_coin.
    MESSAGE: { destination: { kind: 'address', chain: ['own_coin', 'coin'] } },
    PRICE: { tick: { kind: 'token', chain: ['own_coin', 'coin'] } },
    ROLLCALL: { epoch_height: { kind: 'block', on: 'BTC' } },
});
const IN_PART = Object.freeze({
    execution: { execute_action_index: { kind: 'action', chain: 'target_chain' } },
    sections: { block_index: { kind: 'block', chain: 'chain' } },
});

const LIST_KINDS = Object.freeze({ 1: 'token', 2: 'address', 3: 'action' });
const LIST_PARTS = new Set(['list', 'current_list']);

// Parts whose words or values the sender chose: never turned into links.
export const USER_PARTS = new Set([
    'params', 'callback_params', 'details_json', 'options', 'outcome_labels', 'gates', 'ballot_options',
    'constructor_params', 'meta', 'abi', 'permissions',
]);

const SECONDS_PER_BLOCK = Object.freeze({ BTC: 600, DOGE: 60, LTC: 150 });
const DAY = 86400;
const MINED_FIELDS = ['block_index', 'resolved_block', 'settled_block', 'closed_block', 'terminal_block'];

const present = (value) => value !== null && value !== undefined && value !== '';
const wholeNumber = (value) => /^\d+$/.test(String(value)) && Number(value) > 0;

/** Tells whether a planned block must have been mined by now, as far as the answer itself shows. */
export function isMined(value, record, coin, now = Date.now() / 1000) {
    const block = Number(value);
    if (!wholeNumber(value)) return false;
    if (MINED_FIELDS.some((field) => wholeNumber(record?.[field]) && Number(record[field]) >= block)) return true;
    const from = Number(record?.block_index);
    const time = Number(record?.timestamp);
    const spacing = SECONDS_PER_BLOCK[baseOf(coin)];
    if (!from || !time || !spacing) return false;
    // Leaves twice the time the blocks need, and a day more.
    return now - time > (block - from) * spacing * 2 + DAY;
}

const REFUSED = /^invalid: ([A-Z0-9_]+)(?: \((unknown|format|length|reserved|parent unknown|not found)\))?$/;

/** The field an answer reports as naming no token, address or contract. */
export function refusedField(record) {
    const reason = REFUSED.exec(String(record?.status_reason ?? record?.status ?? ''));
    if (!reason) return null;
    return reason[1] === 'CONTRACT_ACTION_INDEX' ? 'contract_index' : reason[1].toLowerCase();
}

/** Tells whether the answer itself says that the thing a field names does not exist. */
function isMissing(name, value, record) {
    if (String(record?.[name]) !== String(value)) return false;
    if (name === 'target_contract_index') return record.result_status === 'no_contract';
    return refusedField(record) === name;
}

/** Tells whether the map names a field. */
export function isLinkField(name) {
    return Object.hasOwn(FIELDS, name);
}

/** The coin of a chain is not a token there. Another chain can hold a token of that name. */
export function isTokenName(tick, coin) {
    return present(tick) && String(tick) !== baseOf(coin);
}

const PAGES = Object.freeze({
    address: addressPage,
    token: (value, coin) => (isTokenName(value, coin)
        ? `/${encodeURIComponent(coin)}/token/${encodeURIComponent(value)}` : null),
    block: (value, coin) => (wholeNumber(value) ? `/${encodeURIComponent(coin)}/block/${value}` : null),
    action: (value, coin) => (wholeNumber(value) ? `/${encodeURIComponent(coin)}/action/${value}` : null),
    contract: (value, coin) => (wholeNumber(value) ? contractHref(value, coin) : null),
    hash: (value, coin) => (/^[0-9a-f]{64}$/i.test(value)
        ? `/${encodeURIComponent(coin)}/tx/${value}` : null),
});

/** The page of one thing, or null where the value names none. */
export function pageOf(kind, value, coin) {
    if (!present(value) || !coin) return null;
    return PAGES[kind]?.(String(value), coin) ?? null;
}

function describe(name, records, part) {
    if (part === 'admit_blocks' && CHAINS.includes(name)) return { kind: 'block', on: name, settles: true };
    const look = (field) => records.find((record) => present(record?.[field]))?.[field];
    if (LIST_PARTS.has(name)) {
        const kind = look('action') === 'LIST' ? LIST_KINDS[look('type')] : null;
        return kind ? { kind } : null;
    }
    const own = (table) => (Object.hasOwn(table ?? {}, name) ? table[name] : null);
    return own(IN_PART[part]) ?? own(IN_ACTION[look('action')]) ?? own(FIELDS);
}

function coinOf(field, records, coin) {
    if (field.on) return coinOnChain(coin, field.on);
    for (const name of [field.chain ?? []].flat()) {
        const record = records.find((candidate) => present(candidate?.[name]));
        if (record) return coinOnChain(coin, record[name]);
    }
    return coin;
}

/**
 * The page a field of an action leads to.
 *
 * @param {string} name Field name in the format of the action.
 * @param {unknown} value One value of the field.
 * @param {object} context
 * @param {string} context.coin Coin of the page.
 * @param {object[]} context.records The record that holds the field first, then those around it.
 * @param {string} [context.part] Name of the part that holds the record.
 * @param {unknown} [context.self] Number of the action whose page shows the field.
 * @param {number} [context.now] Seconds since 1970.
 * @returns {{kind: string, coin: string, href: string} | null} Null where there is nothing to link.
 */
export function fieldLink(name, value, { coin, records, part = null, self = null, now }) {
    if (!present(value) || !coin) return null;
    const field = describe(name, records, part);
    if (!field) return null;
    if (field.kind !== 'action' && records.some((record) => isMissing(name, value, record))) return null;
    const target = coinOf(field, records, coin);
    const href = pageOf(field.kind, value, target);
    if (!href) return null;
    const main = records.at(-1);
    if (field.planned) {
        const dated = records.find((record) => present(record?.block_index) && present(record?.timestamp)) ?? main;
        if (!isMined(value, dated, target, now)) return null;
    }
    if (field.settles && !((now ?? Date.now() / 1000) - Number(main?.timestamp) > DAY)) return null;
    if (field.kind === 'action' && target === coin && self !== null && String(self) === String(value)) return null;
    return { kind: field.kind, coin: target, href };
}
