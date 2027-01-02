/*
 * Copyright © 2025–2026 Dankest, LLC
 * SPDX-License-Identifier: AGPL-3.0-or-later
 * Licensed under the GNU Affero GPL v3.0 or later; see LICENSE.md.
 * A commercial license is available - contact legal@dankest.llc.
 *
 * Typed 200 bodies for docs/openapi.build.js, keyed by the db method a route calls.
 *
 * Every row schema below lists exactly the columns its reader's query selects,
 * typed as the response sink writes them: a BIGINT column (action and block
 * indexes, block times, list references) leaves utility.jsonStringify as a
 * decimal string, a TINYINT/INT column stays a JSON number, and text is a
 * string. test/unit/http/openapi_response_schemas.test.js runs each reader and
 * fails when a selected column and its row schema disagree, so a column added
 * to a query lands here in the same change.
 *
 * Pure data plus two builders: no I/O, no requires, safe to load from a test.
 */
'use strict';

// Column type codes. Upper case never leaves the sink as null; lower case can.
const COLUMN_TYPES = {
    S: { type: 'string' },
    s: { type: ['string', 'null'] },
    D: { type: 'string', pattern: '^[0-9]+$' },
    d: { type: ['string', 'null'], pattern: '^[0-9]+$' },
    I: { type: 'integer' },
    i: { type: ['integer', 'null'] },
};

// Build a row object from 'name:code' pairs, sorted the way the API ksorts rows.
function rowSchema(description, spec, notes, extra) {
    const properties = {};
    for (const field of spec.trim().split(/\s+/)) {
        const [name, code] = field.split(':');
        if (!COLUMN_TYPES[code]) throw new Error(`openapi.schemas: unknown column code ${code} on ${name}`);
        properties[name] = Object.assign({}, COLUMN_TYPES[code],
            notes && notes[name] ? { description: notes[name] } : {});
    }
    Object.assign(properties, extra || {});
    const sorted = {};
    for (const name of Object.keys(properties).sort()) sorted[name] = properties[name];
    return { type: 'object', description, properties: sorted };
}

const TX_TAIL = 'block_index:D timestamp:D tx_hash:s tx_index:d';
const ACTION_HEAD = 'action:S action_index:D action_format:i source:s';
const STATUS_REASON = {
    type: ['string', 'null'],
    readOnly: true,
    description: 'For a DISPENSE rejected because its payment bought zero fills, explains that the payment was below one fill and the coin was kept; null otherwise'
};

// [schema, db method, description, columns, per-column notes]
const ROWS = [
    ['Action', 'getActions', 'One row of the raw action feed',
        'action:S action_index:D action_format:i source:s ' + TX_TAIL],
    ['Address', 'getAddresses', 'ADDRESS action data',
        ACTION_HEAD + ' fee_preference:d require_memo:d dispenser_preference:d memo:s status:s ' + TX_TAIL,
        { dispenser_preference: 'Who may open a dispenser for this address (1=owner only, 2=anyone)' }],
    ['Airdrop', 'getAirdrops', 'AIRDROP action data',
        ACTION_HEAD + ' tick:s list_action_index:d amount:s memo:s status:s ' + TX_TAIL],
    ['Batch', 'getBatches', 'BATCH action data',
        ACTION_HEAD + ' status:s ' + TX_TAIL],
    ['Broadcast', 'getBroadcasts', 'BROADCAST action data',
        ACTION_HEAD + ' message:s value:s fee:s broadcast_action_index:d memo:s status:s ' + TX_TAIL],
    ['Callback', 'getCallbacks', 'CALLBACK action data',
        ACTION_HEAD + ' tick:s callback_tick:s callback_amount:s memo:s status:s ' + TX_TAIL],
    ['Destroy', 'getDestroys', 'DESTROY action data',
        ACTION_HEAD + ' tick:s amount:s memo:s status:s ' + TX_TAIL],
    ['Dividend', 'getDividends', 'DIVIDEND action data',
        ACTION_HEAD + ' tick:s dividend_tick:s amount:s memo:s status:s ' + TX_TAIL],
    ['Dispenser', 'getDispensers', 'DISPENSER action data',
        ACTION_HEAD + ' address:s give_coin:s give_tick:s give_amount:s give_escrow:s give_ownership:i'
            + ' get_coin:s get_tick:s get_amount:s fiat_code:s fiat_amount:s oracle_address:s memo:s status:s ' + TX_TAIL
            + ' escrow_remaining:s current_status:s',
        { give_escrow: 'Amount of GIVE_TICK escrowed when the dispenser was created',
          escrow_remaining: 'Amount of GIVE_TICK left in escrow now (create escrow + refills - payouts); '
            + '"0" once the dispenser is closed, cancelled or expired; null when it cannot be derived',
          current_status: 'The dispenser\'s lifecycle status from its latest status row; `status` is the validity of the creating action only',
          oracle_address: 'The ORACLE_ADDRESS a Mode B dispenser prices against; null otherwise' },
        { price_stale: { type: 'boolean', description: 'True when a fiat-priced dispenser that still takes payments (open or cancelling) has no settlement-usable price at the current indexed tip' },
          current_expiration: { type: ['string', 'integer', 'null'], description: 'Unix time the dispenser expires, its valid edits included; a dispenser with none or 0 sells nothing. Null as well once the dispenser takes no payments' },
          payment_limits: { type: ['object', 'null'],
            description: 'What the allow and block lists of the token sold, the token paid and the dispenser mean for a payment now; null when the dispenser takes no payments or the answer cannot be known',
            properties: {
                blocked_by: { type: ['string', 'null'], enum: ['give_tick', 'get_tick', 'dispenser', 'ownership', null],
                    description: 'Why every payment is refused: a list of that token or of the dispenser refuses the payment address, or the dispenser no longer holds the ownership it sells; null when none does' },
                changing: { type: 'boolean', description: 'True when a list edit that is not in force yet changes whether the payment address is refused' },
                buyers: { type: 'array', items: { type: 'string', enum: ['give_tick', 'get_tick', 'dispenser'] },
                    description: 'Whose lists can refuse a buyer, edits not in force yet included' } } },
          closing: { type: ['object', 'null'],
            description: 'When a dispenser whose current_status is cancelling closes; null in every other state',
            properties: {
                since: { type: 'integer', description: 'Time of the block that holds the cancel, in Unix seconds; on testnet the median time of the 11 blocks before it' },
                closes_after: { type: 'integer', description: 'The first block whose time, counted the same way, is later than this closes the dispenser; a payment confirmed in that block still buys' } } } }],
    ['DispenserCancel', 'getDispenserCancels', 'DISPENSER_CANCEL action data',
        ACTION_HEAD + ' dispenser_action_index:d memo:s status:s ' + TX_TAIL],
    ['DispenserClose', 'getDispenserCloses', 'DISPENSER_CLOSE action data (system-injected, so no transaction fields)',
        'action:S action_index:D action_format:i dispenser_action_index:d dispenser_address:s give_coin:s give_tick:s'
            + ' give_amount:s get_coin:s get_tick:s get_amount:s fiat:s fiat_amount:s oracle_address:s'
            + ' block_index:D timestamp:D status:s close_reason:s',
        { close_reason: 'Why the dispenser closed: empty after an auto-drain, cancelled once the close delay elapses on a cancel' }],
    ['DispenserEdit', 'getDispenserEdits', 'DISPENSER_EDIT action data',
        ACTION_HEAD + ' dispenser_action_index:d give_escrow:s expiration:d allow_list:d block_list:d memo:s status:s ' + TX_TAIL],
    ['DispenserExpire', 'getDispenserExpires', 'DISPENSER_EXPIRE action data (system-injected, so no transaction fields)',
        ACTION_HEAD + ' dispenser_action_index:d block_index:D timestamp:D status:s'],
    ['Dispense', 'getDispenses', 'DISPENSE action data',
        ACTION_HEAD + ' dispenser_action_index:d destination:s give_coin:s give_tick:s give_amount:s give_ownership:i get_coin:s'
            + ' get_tick:s get_amount:s status:s ' + TX_TAIL,
        { get_amount: 'Coin attributed to this dispense. When one payment fills several dispenses in the same transaction, this is that dispense\'s share, not the payment\'s full amount' },
        { status_reason: STATUS_REASON }],
    ['Fee', 'getFees', 'Protocol fee payment data',
        ACTION_HEAD + ' destination:s tick:s method:d amount:s gas_cost:d gas_price:s xchain_amount:s payment_mode:i'
            + ' native_coin_amount:s native_coin:s oracle_round:d fee_preference:i fee_version:i ' + TX_TAIL,
        { method: 'Legacy fee payment method (1=destroy, 2=donate)',
          payment_mode: '1=native coin, 2=XCHAIN balance',
          fee_version: '1=legacy, 2=unified gas' }],
    ['File', 'getFiles', 'FILE action data',
        ACTION_HEAD + ' name:s title:s type:s memo:s status:s gate_ticker:s gate_min_amount:s encryption_method:i key_hash:s ' + TX_TAIL],
    ['Issue', 'getIssues', 'ISSUE action data (the fields as the action declared them)',
        ACTION_HEAD + ' tick:s max_supply:s max_mint:s decimals:s description:s mint_supply:s transfer:s transfer_supply:s'
            + ' lock_max_supply:s lock_mint:s lock_mint_supply:s lock_max_mint:s lock_description:s lock_sleep:s'
            + ' lock_callback:s callback_block:s callback_tick:s callback_amount:s allow_list:d block_list:d'
            + ' mint_address_max:s mint_start_block:s mint_stop_block:s bridge_chains:s min_depth:s lock_bridge:s'
            + ' memo:s status:s ' + TX_TAIL],
    ['Link', 'getLinks', 'LINK action data',
        ACTION_HEAD + ' coin1:s coin1_action_index:d coin2:s coin2_action_index:d memo:s status:s ' + TX_TAIL],
    ['List', 'getLists', 'LIST action data',
        ACTION_HEAD + ' type:s edit:s list_action_index:d name:s description:s memo:s status:s ' + TX_TAIL,
        { name: 'The list\'s current name from its latest valid metadata edit; absent on a replica without list metadata',
          description: 'The list\'s current description from its latest valid metadata edit; absent on a replica without list metadata' }],
    ['SharedList', 'getSharedLists', 'A shared LIST available on this chain',
        'kind:S home_chain:S home_list_index:i local_list_index:i type:i name:s owner:s member_count:i share_block:i'
            + ' share_action_index:i seq:i'],
    ['Message', 'getMessages', 'MESSAGE action data',
        ACTION_HEAD + ' destination:s encryption_method:s encryption_key:s encrypted_message:s plaintext_message:s'
            + ' status:s coin:s ' + TX_TAIL,
        { coin: 'Destination coin network for cross-chain messages' }],
    ['Mint', 'getMints', 'MINT action data',
        ACTION_HEAD + ' destination:s tick:s amount:s memo:s status:s ' + TX_TAIL],
    ['Order', 'getOrders', 'ORDER action data',
        ACTION_HEAD + ' give_coin:s give_tick:s give_amount:s give_ownership:i get_coin:s get_tick:s get_amount:s'
            + ' get_ownership:i get_address:s expiration:d allow_list:d block_list:d payout_legs:s memo:s status:s'
            + ' order_status:s give_remaining:s ' + TX_TAIL,
        { payout_legs: 'JSON [{to,bps}] split of seller proceeds applied at match; null when none',
            order_status: 'The order\'s lifecycle status from its latest status row; `status` is the validity of the creating action only',
            give_remaining: 'give_amount less the valid matches filled against it; 0 when the creating action is not valid' }],
    ['OrderCancel', 'getOrderCancels', 'ORDER_CANCEL action data',
        ACTION_HEAD + ' order_action_index:d memo:s status:s ' + TX_TAIL],
    ['OrderEdit', 'getOrderEdits', 'ORDER_EDIT action data',
        ACTION_HEAD + ' order_action_index:d expiration:d allow_list:d block_list:d memo:s status:s ' + TX_TAIL],
    ['OrderExpire', 'getOrderExpires', 'ORDER_EXPIRE action data (system-injected, so no transaction fields)',
        ACTION_HEAD + ' order_action_index:d block_index:D timestamp:D status:s'],
    ['OrderMatch', 'getOrderMatches', 'ORDER_MATCH action data (system-injected, so no transaction fields)',
        'action:S action_index:D action_format:i give_coin:s give_action_index:d give_amount:s give_ownership:i get_coin:s'
            + ' get_action_index:d get_amount:s get_ownership:i settlement_type:s block_index:D timestamp:D status:s'],
    ['Send', 'getSends', 'SEND action data',
        ACTION_HEAD + ' destination:s tick:s amount:s memo:s status:s legs_total:D leg_total:s mixed_tokens:I ' + TX_TAIL,
        { legs_total: 'Number of matching legs carried by this action before the list response caps them at 10',
          leg_total: 'Exact declared amount across every matching leg when all matching legs use one token; null for mixed-token actions',
          mixed_tokens: '1 when matching legs use different token ticks, otherwise 0' }],
    ['Sleep', 'getSleeps', 'SLEEP action data',
        ACTION_HEAD + ' type:d tick:s resume_block:s memo:s status:s ' + TX_TAIL],
    ['Swap', 'getSwaps', 'SWAP action data',
        ACTION_HEAD + ' give_coin:s give_tick:s give_amount:s give_ownership:i get_coin:s get_tick:s get_amount:s'
            + ' get_ownership:i get_address:s expiration:d allow_list:d block_list:d payout_legs:s memo:s status:s'
            + ' swap_status:s ' + TX_TAIL,
        { swap_status: 'The swap\'s lifecycle status from its latest status row; `status` is the validity of the creating action only' }],
    ['SwapCancel', 'getSwapCancels', 'SWAP_CANCEL action data',
        ACTION_HEAD + ' swap_action_index:d memo:s status:s ' + TX_TAIL],
    ['SwapEdit', 'getSwapEdits', 'SWAP_EDIT action data',
        ACTION_HEAD + ' swap_action_index:d expiration:d allow_list:d block_list:d memo:s status:s ' + TX_TAIL],
    ['SwapExpire', 'getSwapExpires', 'SWAP_EXPIRE action data (system-injected, so no transaction fields)',
        ACTION_HEAD + ' swap_action_index:d block_index:D timestamp:D status:s'],
    ['SwapMatch', 'getSwapMatches', 'SWAP_MATCH action data (system-injected, so no transaction fields)',
        'action:S action_index:D action_format:i give_coin:s give_action_index:d give_ownership:i get_coin:s get_action_index:d get_ownership:i'
            + ' block_index:D timestamp:D status:s'],
    ['Sweep', 'getSweeps', 'SWEEP action data',
        ACTION_HEAD + ' destination:s balances:d ownerships:d orders:d swaps:d dispensers:d memo:s status:s ' + TX_TAIL,
        { balances: 'Nonzero when token balances are swept',
          ownerships: 'Nonzero when token ownerships are swept',
          orders: 'Nonzero when open ORDERs are cancelled and their escrow credited to the destination',
          swaps: 'Nonzero when open SWAPs are cancelled and their escrow credited to the destination',
          dispensers: 'Nonzero when open DISPENSERs are closed and their escrow credited to the destination' }],
    ['Credit', 'getCredits', 'Ledger credit data',
        'action:S action_index:D address:s tick:s amount:s ' + TX_TAIL],
    ['Debit', 'getDebits', 'Ledger debit data',
        'action:S action_index:D address:s tick:s amount:s ' + TX_TAIL],
    ['Escrow', 'getEscrows', 'Escrowed balance data',
        'action:S action_index:D address:s tick:s amount:s ' + TX_TAIL],
    ['Balance', 'getBalances', 'Address token balance data',
        'tick:s amount:s supply:s decimals:i coin_price:s'],
    ['TokenRow', 'getTokens', 'One token from the token search',
        'id:d tick:s supply:s max_supply:s max_mint:s decimals:i lock_max_supply:i lock_mint:i lock_mint_supply:i'
            + ' lock_max_mint:i lock_description:i lock_sleep:i lock_callback:i ' + TX_TAIL],
    ['ContractRow', 'getContracts', 'One deployed contract',
        'action:s action_index:D action_format:i source:s code_hash:S api_version:I cooldown_blocks:i'
            + ' slash_destination:s meta_name:s meta_description:s meta_version:s block_index:d timestamp:d'
            + ' tx_hash:s tx_index:D status:s', null, {
            meta: { type: ['object', 'null'] },
            owner_withdraw: { type: ['boolean', 'null'] },
        }],
    ['Execution', 'getExecutions', 'One contract execution',
        'action:s action_index:D action_format:i contract_index:d caller:s method_name:s gas_used:D gas_limit:D'
            + ' emitted_count:I block_index:d timestamp:d tx_hash:s tx_index:d status:s'],
    ['ContractStateEntry', 'getContractState', 'One current contract state entry',
        'id:D contract_index:D state_key:S state_value:s block_index:D'],
];

const SUMMARY_DETAILS = {
    type: ['object', 'boolean'],
    description: 'Summary fields of the action (tick, amount, destination and the like); false when the action carries none',
};

const HISTORY = rowSchema('History data', 'action:S action_index:D parent_batch_action_index:d status:s ' + TX_TAIL,
    { parent_batch_action_index: 'The BATCH this action rode in; null outside a batch' },
    { details: SUMMARY_DETAILS, status_reason: STATUS_REASON });

const MARKET = rowSchema('DEX market data',
    'tick1:s tick1_price:s tick1_bid:s tick1_ask:s tick1_24hr_price:s tick1_24hr_high:s tick1_24hr_low:s'
        + ' tick1_24hr_change:s tick1_24hr_volume:s tick2:s tick2_price:s tick2_bid:s tick2_ask:s tick2_24hr_price:s'
        + ' tick2_24hr_high:s tick2_24hr_low:s tick2_24hr_change:s tick2_24hr_volume:s last_updated:d',
    null, { id: { type: 'integer' } });

const TRADE_SIDE = { type: 'string', enum: ['buy', 'sell'] };

const MARKET_HISTORY = rowSchema('DEX market history data', 'action_index:D block_index:D timestamp:D', null, {
    type: TRADE_SIDE, price: { type: 'string' }, amount: { type: 'string' } });

const MARKET_ORDER = rowSchema('DEX market order data', 'action_index:D', null, {
    type: TRADE_SIDE, price: { type: 'string' }, amount: { type: ['string', 'null'] },
    expiration: { type: ['string', 'integer', 'null'],
        description: 'Expiration block: a decimal string, or a number once an ORDER_EDIT has changed it' } });

const LEDGER_EFFECT = rowSchema('One ledger row the action wrote', 'address:s tick:s amount:s');
const LEDGER_EFFECTS = (what) => ({ type: ['array', 'null'], items: LEDGER_EFFECT, description: `The ${what} this action wrote; null when none` });

const ACTION_FEE = rowSchema('The protocol fee this action paid',
    'source:s destination:s tick:s amount:s method:d gas_cost:d gas_price:s xchain_amount:s payment_mode:i'
        + ' native_coin_amount:s native_coin:s oracle_round:d fee_preference:i fee_version:i');

const RUNTIME = { type: 'string', description: 'Amount of time to execute and return the data' };
const NULLABLE_STRING = { type: ['string', 'null'] };
const NULLABLE_INTEGER = { type: ['integer', 'null'] };
const DECIMAL_WEIGHT = { type: 'string', pattern: '^[0-9]+(\\.[0-9]+)?$' };

const GOVERNANCE_TIMELINE_ITEM = {
    type: 'object',
    properties: {
        kind: { type: 'string', enum: ['opened', 'ballot', 'delegation', 'finalized', 'failed'] },
        action_index: { type: 'integer' },
        block_index: { type: 'integer' },
        timestamp: { type: 'integer' },
        address: NULLABLE_STRING,
        delegate: NULLABLE_STRING,
        choices: { type: 'array', items: { type: 'integer' } },
        replaced: { type: 'boolean' },
    },
    required: ['kind', 'action_index', 'block_index', 'timestamp', 'address', 'delegate', 'choices', 'replaced'],
};

const GOVERNANCE_STATS = {
    type: 'object',
    properties: {
        coin: { type: 'string' },
        counts_ready: { type: 'boolean' },
        polls: {
            type: ['object', 'null'],
            properties: {
                total: { type: 'integer' }, open: { type: 'integer' }, finalized: { type: 'integer' },
                failed_quorum: { type: 'integer' }, refused: { type: 'integer' },
            },
            required: ['total', 'open', 'finalized', 'failed_quorum', 'refused'],
        },
        ballots: {
            type: 'object',
            properties: { total: NULLABLE_INTEGER, last_7d: NULLABLE_INTEGER },
            required: ['total', 'last_7d'],
        },
        latest: {
            type: ['object', 'null'],
            properties: {
                poll_index: { type: 'integer' }, tick: { type: 'string' }, question: { type: 'string' },
                source: { type: 'string' }, options: { type: 'array', items: { type: 'string' } },
                poll_status: { type: 'string' }, winning_option: NULLABLE_INTEGER, fail_reason: NULLABLE_STRING,
                decided_early: { type: 'integer', enum: [0, 1] },
                weight_mode: { type: 'string' }, tally_mode: { type: 'string' },
                total_weight: DECIMAL_WEIGHT, total_voters: { type: 'integer' }, min_voters: { type: 'integer' },
                min_voters_met: { type: 'integer', enum: [0, 1] }, quorum: DECIMAL_WEIGHT,
                quorum_met: { type: 'integer', enum: [0, 1] },
                block_index: { type: 'integer' }, timestamp: { type: 'integer' }, end_block: { type: 'integer' },
                close_block: { type: 'integer' }, resolved_block: { type: 'integer' }, resolved_time: { type: 'integer' },
                delegations_active: NULLABLE_INTEGER,
                results: {
                    type: 'array', items: {
                        type: 'object',
                        properties: {
                            option_index: { type: 'integer' }, total_weight: DECIMAL_WEIGHT,
                            voter_count: { type: 'integer' },
                        },
                        required: ['option_index', 'total_weight', 'voter_count'],
                    },
                },
                timeline: { type: 'array', items: { $ref: '#/components/schemas/GovernanceTimelineItem' } },
                timeline_truncated: { type: 'boolean' },
            },
            required: ['poll_index', 'tick', 'question', 'source', 'options', 'poll_status', 'winning_option',
                'fail_reason', 'decided_early', 'weight_mode', 'tally_mode', 'total_weight', 'total_voters',
                'min_voters', 'min_voters_met', 'quorum', 'quorum_met', 'block_index', 'timestamp', 'end_block',
                'close_block', 'resolved_block', 'resolved_time', 'delegations_active', 'results', 'timeline',
                'timeline_truncated'],
        },
        runtime: RUNTIME,
        counting: {
            type: 'array', items: { type: 'string' },
            description: 'counter families still being built; their sections are null',
        },
    },
    required: ['coin', 'counts_ready', 'polls', 'ballots', 'latest', 'counting'],
};

const ACTION_DETAIL = {
    type: 'object',
    description: 'One action, fully decoded. Carries the fields its action type defines (the columns its list route serves plus any detail-only sections) and the ledger tail below, which every action carries.',
    properties: {
        action: { type: 'string' },
        action_format: NULLABLE_INTEGER,
        action_index: COLUMN_TYPES.D,
        block: Object.assign({}, COLUMN_TYPES.d, {
            description: 'Alias of block_index on a multi-part FILE part\'s action index'
        }),
        block_index: COLUMN_TYPES.d,
        credits: LEDGER_EFFECTS('credits'),
        debits: LEDGER_EFFECTS('debits'),
        escrows: LEDGER_EFFECTS('escrows'),
        fee: { oneOf: [{ type: 'null' }, ACTION_FEE], description: 'Action fee information; null when the action paid none' },
        file_part: {
            type: 'object',
            description: 'Multi-part file part metadata; served only on a part\'s action index',
            properties: {
                file_hash: { type: 'string', pattern: '^[0-9a-f]{64}$' },
                manifest_action_index: NULLABLE_INTEGER,
                part_index: { type: 'integer', minimum: 0, maximum: 65534 },
            },
            required: ['file_hash', 'part_index', 'manifest_action_index'],
        },
        multipart: {
            type: 'object',
            description: 'Multi-part file assembly state; served only on a multi-part manifest\'s detail',
            properties: {
                file_hash: { type: 'string', pattern: '^[0-9a-f]{64}$' },
                parts_received: { type: 'integer', minimum: 0, maximum: 65535 },
                status: { type: 'string', enum: ['pending', 'complete', 'mismatch'] },
                total_bytes: { type: 'integer', minimum: 1, maximum: 262140000000 },
                total_parts: { type: 'integer', minimum: 2, maximum: 65535 },
            },
            required: ['file_hash', 'total_parts', 'parts_received', 'total_bytes', 'status'],
        },
        runtime: RUNTIME,
        source: NULLABLE_STRING,
        status: NULLABLE_STRING,
        status_reason: STATUS_REASON,
        timestamp: COLUMN_TYPES.d,
        tx_data: { type: ['string', 'null'], description: 'The decoded action string of the carrying transaction; null for a system-injected action' },
        tx_hash: NULLABLE_STRING,
        tx_index: COLUMN_TYPES.d,
    },
};

function pendingIndexerSchema() {
    return {
        type: 'object', required: ['last_block', 'decoder_tip', 'state', 'wait_clears_at'], properties: {
            last_block: { type: ['string', 'null'], pattern: '^\\d+$' },
            decoder_tip: { type: ['string', 'null'], pattern: '^\\d+$' },
            state: { type: ['string', 'null'], enum: ['live', 'behind', 'future_block_wait', null] },
            wait_clears_at: { type: ['string', 'null'], format: 'date-time' },
        },
    };
}

const BLOCK = {
    description: 'COIN block data',
    oneOf: [
        {
            type: 'object',
            properties: {
                actions_hash: { type: ['string', 'null'], description: 'sha256 of the block\'s actions data' },
                block_index: COLUMN_TYPES.D,
                contract_hash: { type: ['string', 'null'], description: 'sha256 of the block\'s contract data' },
                ledger_hash: { type: ['string', 'null'], description: 'sha256 of the block\'s credits, debits, escrows and balances' },
                runtime: RUNTIME,
                state_hash: { type: ['string', 'null'], description: 'sha256 of in-place mutations and backdated credits (replication integrity only)' },
                timestamp: COLUMN_TYPES.D,
            },
            required: ['block_index', 'timestamp'],
            not: { required: ['state'] },
        },
        {
            type: 'object',
            properties: {
                block_hash: { type: ['string', 'null'], description: 'Base-chain block hash when known' },
                block_index: COLUMN_TYPES.D,
                indexer: pendingIndexerSchema(),
                state: { type: 'string', enum: ['confirmed_indexing'] },
                timestamp: COLUMN_TYPES.D,
                transactions: {
                    type: 'array',
                    description: 'XChain-carrying transactions decoded from a block that is awaiting indexer admission',
                    items: {
                        type: 'object',
                        required: ['tx_hash', 'action', 'action_index', 'data'],
                        properties: {
                            tx_hash: { type: 'string' }, action: { type: ['string', 'null'] },
                            action_index: { type: 'null' }, data: { type: ['string', 'null'] },
                        },
                    },
                },
            },
            required: ['block_index', 'timestamp', 'block_hash', 'indexer', 'state', 'transactions'],
        },
    ],
};

const TRANSACTION = {
    type: 'object',
    description: 'Transaction data. An unknown transaction answers only an empty actions list and a null tx_data.',
    properties: {
        actions: {
            type: 'array',
            description: 'Actions this transaction carried, newest first',
            items: rowSchema('One action summary', 'action:s action_index:D status:s', null,
                { details: SUMMARY_DETAILS, status_reason: STATUS_REASON }),
        },
        block_index: COLUMN_TYPES.D,
        compact: { type: 'boolean', description: 'True for the opt-in view=summary response' },
        network_fee: {
            type: ['integer', 'null'],
            description: 'Miner fee paid by the transaction, in satoshis, or null when it is not known',
        },
        primary_action: {
            $ref: '#/components/schemas/ActionDetail',
            description: 'Full detail for the primary action when include=primary_action; absent otherwise',
        },
        runtime: RUNTIME,
        source: NULLABLE_STRING,
        timestamp: COLUMN_TYPES.D,
        tx_data: { type: ['string', 'null'], description: 'The decoded action string the transaction carries' },
        tx_data_preview: { type: ['string', 'null'], maxLength: 512 },
        tx_data_length: { type: 'integer', minimum: 0 },
        tx_hash: NULLABLE_STRING,
        tx_index: COLUMN_TYPES.D,
    },
    required: ['actions'],
};

const AMOUNTS_OR_NULL = (names, schema) => Object.fromEntries(names.map((n) => [n, schema]));

const ADDRESS_INFO = {
    type: 'object',
    description: 'Address information (type, native-coin balances and UTXO counts from this coin\'s UTXO tracker, controller bindings). Tracker fields stay null when no tracker is configured or it is unreachable.',
    properties: {
        address: { type: 'string' },
        balances: { type: 'object', description: 'Balances of COIN as decimal strings. Confirmed includes immature coinbase outputs; immature is that unspendable portion and is null when the tracker does not report it.',
            properties: AMOUNTS_OR_NULL(['confirmed', 'pending', 'received', 'immature'], NULLABLE_STRING) },
        controllers: { type: 'array', items: { type: 'object' }, description: 'Controller bindings still gating this address\'s native actions; empty when none' },
        estimated_value: { type: 'object', description: 'Estimated value of the confirmed balance in COIN and in USD',
            properties: AMOUNTS_OR_NULL(['btc', 'usd'], NULLABLE_STRING) },
        info: { type: 'object', properties: {
            address: { type: 'string' },
            address_id: { type: ['integer', 'null'], description: 'The address\'s deterministic index id, for ^<id> compaction; null when not deterministic' } } },
        mempool_ready: { type: 'boolean', description: 'Present only when the tracker reports it' },
        runtime: RUNTIME,
        tracker_available: { type: 'boolean', description: 'False when no tracker is configured, it is unreachable, or it reports itself not synced (behind its node or halted); the tracker figures are then null' },
        type: { type: ['string', 'null'], description: 'Address Type (P2PKH, P2SH, Bech32, P2TR)' },
        utxos: { type: 'object', description: 'Unspent Transaction Output counts (UTXOs)',
            properties: AMOUNTS_OR_NULL(['confirmed', 'pending'], NULLABLE_INTEGER) },
    },
    required: ['address', 'balances', 'utxos', 'estimated_value', 'tracker_available', 'controllers', 'info'],
};

const CONTRACT = {
    type: 'object',
    description: 'One deployed contract with its permissions manifest. `permissions` is the declared emission allowlist, null when the contract declared none; `permissions_error` is true when the stored manifest JSON is unreadable, so a null `permissions` then means unknown rather than unrestricted.',
    properties: {
        abi: { type: ['object', 'null'] },
        action: NULLABLE_STRING,
        action_format: NULLABLE_INTEGER,
        action_index: COLUMN_TYPES.D,
        api_version: { type: 'integer' },
        block_index: COLUMN_TYPES.d,
        code: { type: 'string' },
        code_hash: { type: 'string' },
        code_hash_ok: { type: 'boolean' },
        constructor_params: NULLABLE_STRING,
        cooldown_blocks: NULLABLE_INTEGER,
        max_take_bps: { type: ['integer', 'null'], description: 'Per-contract fee cap in basis points; null when the global cap applies' },
        meta: { type: ['object', 'null'] },
        meta_description: NULLABLE_STRING,
        meta_name: NULLABLE_STRING,
        meta_version: NULLABLE_STRING,
        methods: { type: ['array', 'null'], items: { type: 'string' } },
        owner_withdraw: { type: ['boolean', 'null'] },
        permissions: { type: ['array', 'null'], items: { type: 'string' } },
        permissions_error: { type: 'boolean', description: 'True when the stored permissions JSON could not be parsed' },
        runtime: RUNTIME,
        slash_destination: NULLABLE_STRING,
        source: NULLABLE_STRING,
        status: NULLABLE_STRING,
        timestamp: COLUMN_TYPES.d,
        tx_hash: NULLABLE_STRING,
        tx_index: COLUMN_TYPES.D,
        vm_query_enabled: { type: 'boolean' },
        wallet_url: { type: 'string' },
    },
    required: ['permissions', 'permissions_error'],
};

const EXECUTION_DETAIL = rowSchema('One contract execution with its input and error detail',
    'action:s action_index:D action_format:i contract_index:d caller:s method_name:s input_params:s gas_used:D'
        + ' gas_limit:D emitted_count:I error_message:s block_index:d timestamp:d tx_hash:s tx_index:d status:s');

const BOOL_MAP = (names) => Object.fromEntries(names.map((n) => [n, { type: 'boolean' }]));
const NUMBER = { type: 'number' };

const TOKEN = {
    type: 'object',
    description: 'Token data. `locks.bridge` and the bridge fields of `info` appear only on a database that carries the bridge columns.',
    properties: {
        callback: { type: 'object', properties: {
            amount: { type: ['string', 'null'] }, block: COLUMN_TYPES.d, price: NULLABLE_STRING, tick: NULLABLE_STRING } },
        controllers: { type: 'array', items: { type: 'object' } },
        info: { type: 'object', properties: {
            bridge_chains: NULLABLE_STRING, bridged: NULLABLE_INTEGER, coin: { type: 'string' },
            decimals: { type: 'integer' }, description: NULLABLE_STRING, escrow_action_index: COLUMN_TYPES.d,
            min_depth: COLUMN_TYPES.d, owner: NULLABLE_STRING, tick: NULLABLE_STRING,
            tick_id: { type: ['integer', 'null'], description: 'Deterministic ticker id, for ^<id> compaction; null when not deterministic' } } },
        linked_files: { type: 'array', items: { type: 'object', properties: {
            action_index: { type: 'integer' }, block_index: { type: 'integer' }, gated: { type: 'boolean' },
            name: NULLABLE_STRING, title: NULLABLE_STRING, type: NULLABLE_STRING } } },
        lists: { type: 'object', properties: AMOUNTS_OR_NULL(['allow', 'block'], NULLABLE_INTEGER) },
        locks: { type: 'object', properties: BOOL_MAP(['bridge', 'callback', 'description', 'max_mint', 'max_supply', 'mint', 'mint_supply', 'sleep']) },
        market: { type: 'object', properties: { floor: NUMBER, price: NUMBER } },
        mints: { type: 'object', properties: AMOUNTS_OR_NULL(['address_max', 'max', 'start_block', 'stop_block'], NUMBER) },
        open_polls: { type: 'array', items: { type: 'object' } },
        projects: { type: 'array', items: { type: 'object' } },
        registry: { oneOf: [{ type: 'null' }, { type: 'object', properties: AMOUNTS_OR_NULL(
            ['link_action_index', 'membership_action_index', 'roster_action_index', 'total'], { type: 'integer' }) }] },
        runtime: RUNTIME,
        supply: { type: 'object', properties: {
            current: NULLABLE_STRING, decimals: { type: 'integer' }, max: NULLABLE_STRING } },
    },
    required: ['info', 'callback', 'market', 'lists', 'locks', 'mints', 'supply'],
};

const PRICE_LEVEL = { type: 'array', items: { type: 'string' }, minItems: 2, maxItems: 2, description: '[price, amount]' };

const ORDERBOOK = {
    type: 'object',
    description: 'DEX market orderbook data',
    properties: {
        asks: { type: 'array', items: PRICE_LEVEL, description: 'Open asks aggregated by price, lowest first' },
        bids: { type: 'array', items: PRICE_LEVEL, description: 'Open bids aggregated by price, highest first' },
        market: { type: 'string', description: 'TICK1/TICK2; present only when the book has orders' },
        runtime: RUNTIME,
    },
    required: ['asks', 'bids'],
};

const PENDING_LEG = {
    type: 'object', required: ['address', 'tick', 'amount'],
    properties: {
        address: { type: 'string' }, tick: { type: 'string' },
        amount: { type: 'string', pattern: '^\\d+(?:\\.\\d+)?$' },
    },
};
const PENDING_EFFECTS = {
    type: 'object', required: ['credits', 'debits'], properties: {
        credits: { type: 'array', items: PENDING_LEG },
        debits: { type: 'array', items: PENDING_LEG },
    },
};
const PENDING_INDEXER = {
    type: 'object', required: ['last_block', 'decoder_tip', 'state', 'wait_clears_at'], properties: {
        last_block: { type: ['string', 'null'], pattern: '^\\d+$' },
        decoder_tip: { type: ['string', 'null'], pattern: '^\\d+$' },
        state: { type: ['string', 'null'], enum: ['live', 'behind', 'future_block_wait', null] },
        wait_clears_at: { type: ['string', 'null'], format: 'date-time' },
    },
};
const PENDING_ROW = {
    type: 'object', required: ['tx_hash', 'block_index', 'block_time', 'source', 'action', 'data', 'pending'],
    properties: {
        tx_hash: { type: 'string' }, block_index: { type: ['string', 'null'], pattern: '^\\d+$' },
        block_time: { type: ['string', 'null'], pattern: '^\\d+$' },
        first_seen: { type: ['integer', 'null'] }, action_index: { type: 'null' },
        source: { type: ['string', 'null'] }, action: { type: ['string', 'null'] }, data: { type: ['string', 'null'] },
        data_length: { type: 'integer', minimum: 0 },
        state: { type: 'string', enum: ['confirmed_indexing', 'unconfirmed'] },
        pending: PENDING_EFFECTS,
        recipient_count: { type: 'integer', minimum: 1 },
        recipient_total: { type: 'string', pattern: '^\\d+(?:\\.\\d+)?$' },
        recipient_tick: { type: 'string' },
        recipient_address: { type: 'string' },
    },
};
const TX_STATE = {
    type: 'object',
    required: ['tx_hash', 'state', 'block_index', 'block_time', 'source', 'action', 'first_seen', 'confirmations', 'pending', 'indexer'],
    properties: Object.assign({}, PENDING_ROW.properties, {
        state: { type: 'string', enum: ['indexed', 'confirmed', 'confirmed_indexing', 'unconfirmed', 'dropped', 'unknown', 'unavailable'] },
        first_seen: { type: ['integer', 'null'] }, indexer: PENDING_INDEXER, runtime: RUNTIME,
        confirmations: { type: ['integer', 'null'], minimum: 1 },
        compact: { type: 'boolean' },
        data_preview: { type: ['string', 'null'], maxLength: 512 },
        data_length: { type: 'integer', minimum: 0 },
        pending_counts: { type: 'object', properties: {
            credits: { type: 'integer', minimum: 0 }, debits: { type: 'integer', minimum: 0 },
        } },
        pending_totals: { type: 'object', properties: {
            credits: { type: 'array', items: { type: 'object' } },
            debits: { type: 'array', items: { type: 'object' } },
        } },
    }),
};
const PENDING_RESPONSE = {
    type: 'object', required: ['data', 'total', 'indexer'], properties: {
        data: { type: 'array', maxItems: 500, items: PENDING_ROW }, total: { type: 'integer' },
        indexer: PENDING_INDEXER, totals: { type: 'array', items: {
            type: 'object', required: ['tick', 'credit', 'debit'], properties: {
                tick: { type: 'string' }, credit: { type: 'string' }, debit: { type: 'string' },
            },
        } }, runtime: RUNTIME,
    },
};

// /status body, kept field-for-field with getStatus by the tip-freshness suite.
const EXPLORER_STATUS = {
    "type": "object",
    "description": "Explorer status data",
    "properties": {
        "available": {
            "type": "object",
            "description": "Coin networks this instance serves, keyed by coin ticker, starting from the configured availability map. By default a coin the tip-age gate marks stale stays listed here, because it is still served with a freshness marker, so being in this map does NOT mean the data is current; read 'stale' and 'tip_age_seconds' for that. Only a deployment that sets EXPLORER_STALE_FAIL_CLOSED=1 (its data routes then answer 503 COIN_DATA_STALE for that coin) removes a stale coin from this map, per request, while the coin still appears in 'supported'. Read this to decide whether to query a coin; read 'supported' to learn which coins the instance knows about at all.",
            "additionalProperties": {
                "type": "string"
            }
        },
        "hub_config_fetched_at": {
            "type": [
                "string",
                "null"
            ],
            "description": "ISO-8601 timestamp of the last successful hub-config fetch. null until the first successful fetch.",
            "format": "date-time"
        },
        "hub_config_age_seconds": {
            "type": [
                "integer",
                "null"
            ],
            "description": "Seconds since the last successful hub-config fetch. A climbing value means the served hub-derived config is stale. null until the first successful fetch."
        },
        "hub_consensus_hash_mismatch": {
            "type": [
                "boolean",
                "null"
            ],
            "description": "Whether the hub's per-network coin-registry consensus hashes disagree with this explorer's bundled registry. true means at least one mismatch, false means every advertised hash matches, and null means the hub did not advertise hashes."
        },
        "hub_consensus_hash_mismatch_details": {
            "type": "array",
            "description": "One diagnostic string per hub consensus-hash mismatch. Empty when no mismatch is known.",
            "items": {
                "type": "string"
            }
        },
        "last_block": {
            "type": "object",
            "description": "Most recent block index processed by the indexer, keyed by coin ticker (e.g. RBTC: 850). Value is null for a coin whose per-coin DB read failed (the outage this health endpoint exists to surface).",
            "additionalProperties": {
                "type": [
                    "integer",
                    "null"
                ]
            }
        },
        "last_block_time": {
            "type": "object",
            "description": "Unix block_time of the most recent block processed by the indexer, keyed by coin ticker. Compare against the chain tip to detect indexer lag. Value is null for a coin whose per-coin DB read failed.",
            "additionalProperties": {
                "type": [
                    "integer",
                    "null"
                ]
            }
        },
        "list_any_coin_items": {
            "type": "object",
            "description": "Whether an address LIST (TYPE=2) create or edit accepts any configured coin's address, keyed by coin ticker: true once TOKEN_POLICY_INHERITANCE_ACTIVATION is active at that coin's indexed tip. false below the activation, and also when the tip could not be read or the ticker resolves to no configured coin, so a client keeps other-coin addresses out unless this reads true. Only coins this instance measures appear here.",
            "additionalProperties": {
                "type": "boolean"
            }
        },
        "decoder_tip": {
            "type": "object",
            "description": "Decoder's highest processed block index, keyed by coin ticker. null when the decoder tip is unavailable.",
            "additionalProperties": {
                "type": [
                    "integer",
                    "null"
                ]
            }
        },
        "decoder_lag_blocks": {
            "type": "object",
            "description": "decoder_tip minus last_block (how far the indexer trails the decoder), keyed by coin ticker. null when the decoder tip is unavailable.",
            "additionalProperties": {
                "type": [
                    "integer",
                    "null"
                ]
            }
        },
        "tip_age_seconds": {
            "type": "object",
            "description": "Wall-clock seconds between now and the block_time of the newest indexed block, keyed by coin ticker. Never negative: a tip dated ahead of this host clamps to 0 here and reports its skew in tip_future_seconds. null when that block_time is missing or unreadable. Unlike decoder_lag_blocks this sees a JOINT indexer+decoder freeze, because it measures against the local clock rather than against the other replica. Only coins this instance measures (those with a live pool) appear here.",
            "additionalProperties": {
                "type": [
                    "integer",
                    "null"
                ]
            }
        },
        "tip_future_seconds": {
            "type": "object",
            "description": "Seconds the newest indexed block is dated AHEAD of this host's clock, keyed by coin ticker; 0 when the tip is not ahead, null when block_time is missing or unreadable. A non-zero value is host clock drift or a chain with lax timestamp rules, and it means tip_age_seconds is clamped rather than measured. Skew past the tolerance (EXPLORER_TIP_MAX_FUTURE_SKEW_S_<COIN>, else EXPLORER_TIP_MAX_FUTURE_SKEW_S, default 7200; 0 disables the check) reads stale, so a future-dated tip cannot pass as fresh indefinitely. Only coins this instance measures appear here.",
            "additionalProperties": {
                "type": [
                    "integer",
                    "null"
                ]
            }
        },
        "indexer_state": {
            "type": "object",
            "description": "Why the indexer trails the decoder, keyed by coin ticker. 'live' when decoder_lag_blocks is 0; 'future_block_wait' when the next block (last_block + 1) carries a block_time dated ahead of this host's clock, meaning no node on the chain may commit it yet and the pause is consensus rather than failure; 'behind' when that next block is already admissible and still uncommitted, which is the state worth alerting on; null when it cannot be determined. Read this field, NOT tip_future_seconds, to tell a deliberate wait apart from a wedge: tip_future_seconds describes the block the indexer has already committed, which is always past-dated, so it reads 0 for the whole duration of a future_block_wait. Chains with lax timestamp rules (Bitcoin testnet4 rides the 20-minute minimum-difficulty rule, stamping blocks about 1201s apart into the future) sit in future_block_wait as their steady state. Only coins this instance measures appear here.",
            "additionalProperties": {
                "type": [
                    "string",
                    "null"
                ]
            }
        },
        "next_block_time": {
            "type": "object",
            "description": "The decoder's recorded block_time (unix seconds) for the next block the indexer must commit (last_block + 1), keyed by coin ticker. Read from the decoder DB because the indexer has not committed that block yet. null when the indexer is at the decoder tip, the decoder DB is unreachable, or that block carries no usable timestamp. Only coins this instance measures appear here.",
            "additionalProperties": {
                "type": [
                    "integer",
                    "null"
                ]
            }
        },
        "next_block_future_seconds": {
            "type": "object",
            "description": "Seconds the next block to be committed is dated AHEAD of this host's clock, keyed by coin ticker; 0 when it is not ahead, null when unknown. This is the honest measure of a consensus wait, and the value tip_future_seconds is often mistaken for. Only coins this instance measures appear here.",
            "additionalProperties": {
                "type": [
                    "integer",
                    "null"
                ]
            }
        },
        "indexer_wait_clears_at": {
            "type": "object",
            "description": "ISO-8601 instant at which the current indexer wait may first clear, keyed by coin ticker. For 'future_block_wait', this is when this host's clock reaches the next block's timestamp and the block becomes committable. For 'behind' on a time-bounded indexer barrier, this is the indexer's own stallClearsAt while the indexer still reports that instant as ahead. null otherwise, including an ordinary slow indexer, a barrier keyed to height rather than time, and a barrier whose clear time has already passed. Present so a client can render a countdown rather than leaving a confirmed-but-unindexed transaction looking lost. Only coins this instance measures appear here.",
            "additionalProperties": {
                "type": [
                    "string",
                    "null"
                ]
            }
        },
        "stale": {
            "type": "object",
            "description": "Tip-freshness verdict per coin ticker: true when tip_age_seconds has passed that coin's max tip age (EXPLORER_TIP_MAX_AGE_S_<COIN>, else EXPLORER_TIP_MAX_AGE_S, default 21600; 0 disables the gate), and also true when tip_future_seconds has passed that coin's max future skew. Fails closed, so a missing or unreadable block_time also reads true. A true entry stays in 'available' by default (the coin is still served, with a freshness marker) and is removed from 'available' only when the deployment sets EXPLORER_STALE_FAIL_CLOSED=1; it always stays in 'supported'. Read this map, not 'available', to judge freshness. Only coins this instance measures appear here.",
            "additionalProperties": {
                "type": "boolean"
            }
        },
        "health": {
            "type": "string",
            "enum": ["ok", "degraded"],
            "description": "Overall hub-source verdict. degraded when any coin with a configured decoder has an empty, stale, or unavailable checkpoint source, or a stale or unavailable mainnet finalized price source; a never-finalized price source does not degrade health."
        },
        "hub_source": {
            "type": "object",
            "description": "Checkpoint-source freshness per coin with a configured decoder: ok, empty when state_checkpoints has no row for that chain and network, stale when its newest row is older than EXPLORER_HUB_SOURCE_MAX_AGE_S_<COIN>, else EXPLORER_HUB_SOURCE_MAX_AGE_S, default 10800 seconds, or unavailable when the read fails.",
            "additionalProperties": {
                "type": "string",
                "enum": ["ok", "empty", "stale", "unavailable"]
            }
        },
        "hub_price": {
            "type": "object",
            "description": "Finalized hub-price freshness per coin with a configured decoder: mainnet is ok, stale when the newest finalized round is older than EXPLORER_HUB_PRICE_MAX_AGE_S_<COIN>, else EXPLORER_HUB_PRICE_MAX_AGE_S, default 1200 seconds, none when no round has finalized, or unavailable when the read fails; testnet and regtest are none because they have no oracle market.",
            "additionalProperties": {
                "type": "string",
                "enum": ["ok", "stale", "none", "unavailable"]
            }
        },
        "replica_halted": {
            "type": "object",
            "description": "Durable consensus-divergence halt verdict per coin ticker, read from xchain-sync's sync_halt tables on the indexer and decoder replicas (true = either database has an active, uncleared halt row). A halted replica keeps reporting a small lag until its source mints past it, so this is detectable neither by 'stale' nor by tip_age_seconds; it composes with 'stale' rather than replacing it (immediate detection here, eventual detection there). true/false only when both tables were read successfully; null when the signal could not be determined (table absent, e.g. a DB not built by the sync client, or the read failed) and is never coerced to false. Only coins this instance measures appear here.",
            "additionalProperties": {
                "type": [
                    "boolean",
                    "null"
                ]
            }
        },
        "chain_tip": {
            "type": "object",
            "description": "Coin node's chain tip as the decoder reports it, keyed by coin ticker. null when the decoder health call is unavailable.",
            "additionalProperties": {
                "type": [
                    "integer",
                    "null"
                ]
            }
        },
        "chain_lag_blocks": {
            "type": "object",
            "description": "Decoder's self-reported gap to the chain tip, keyed by coin ticker. null when the decoder health call is unavailable.",
            "additionalProperties": {
                "type": [
                    "integer",
                    "null"
                ]
            }
        },
        "decoder_health": {
            "type": "object",
            "description": "Decoder self-reported status per coin ticker: 'healthy', 'unhealthy', 'reorg-halt-parked' (the decoder has stopped on a durable REORG_HALT marker that only an operator clear removes), 'reorg-halted' (the decoder carries that marker but is still parsing), 'reorg-halt-unverified' (the decoder reports healthy but has not read its REORG_HALT marker since it started, so a durable halt cannot be ruled out), all ranked above 'node-stale' and the decoder's own status, 'node-stale' (the decoder's cached coin-node height is frozen, so chain_tip and chain_lag_blocks are nulled out), 'unconfigured' (no decoder URL set), 'unreachable' (health call failed), or 'rate-limited' (the decoder answered 429 and no earlier good reading is held, a transient condition distinct from 'unreachable'). The set can grow, so treat an unlisted value as unknown rather than failing.",
            "additionalProperties": {
                "type": "string"
            }
        },
        "supported": {
            "type": "object",
            "description": "Every coin network the XChain platform defines for this instance, keyed by coin ticker with a display name as the value. Static per config: the tip-age gate never removes a coin from here, and removes a stale coin from 'available' only under EXPLORER_STALE_FAIL_CLOSED=1.",
            "additionalProperties": {
                "type": "string"
            }
        }
    }
};

// Paged list body: the envelope plus this route's row type.
function listBody(rowName, extra) {
    const properties = Object.assign({
        total: { type: 'integer', description: 'Total number of records available' },
        data: { type: 'array', items: { $ref: '#/components/schemas/' + rowName } },
        runtime: RUNTIME,
    }, extra || {});
    return { type: 'object', properties, required: ['total', 'data'] };
}

// The market readers hand back COUNT(*) untouched, so the sink writes it as a string.
const STRING_TOTAL = { total: { type: 'string', pattern: '^[0-9]+$', description: 'Total number of records available, as a decimal string' } };

const HOLDER = listBody('HolderRow', {
    coin_price: { type: 'string', description: 'Token price in COIN; absent when the token has no holders' },
    decimals: { type: 'integer', description: 'Absent when the token has no holders' },
    supply: { type: 'string', description: 'Absent when the token has no holders' },
    tick: { type: 'string', description: 'Absent when the token has no holders' },
});
HOLDER.description = 'Token holder data';

function countBody(description, fields) {
    return {
        type: 'object',
        description,
        properties: Object.fromEntries(fields.map((field) => [field, {
            type: 'integer', minimum: 0,
        }])),
        required: fields,
    };
}

const HOME = {
    type: 'object',
    properties: {
        network: { $ref: '#/components/schemas/NetworkResponse' },
        blocks: listBody('Block'),
        history: listBody('History'),
        actions: listBody('Action'),
        actionsTotal: { type: 'integer', description: 'Total number of actions available' },
        runtime: RUNTIME,
    },
    required: ['network', 'blocks', 'history', 'actions', 'actionsTotal'],
};

const CHECKPOINT = rowSchema('One quorum-signed state checkpoint',
    'chain:S network:S block_index:D block_hash:S ledger_hash:S actions_hash:S contract_hash:S'
        + ' created_at:S checkpoint_seq:D snapshot_block:D state_root:s state_root_version:i'
        + ' block_merkle_root:s block_merkle_version:i validator_signatures:s signer_count:I',
    null,
    {
        validator_signatures: {
            type: 'array',
            items: { type: 'object' },
            description: 'Validator signatures over the canonical checkpoint commitment',
        },
    });

const COMPONENT_SCHEMAS = Object.assign(
    Object.fromEntries(ROWS.map(([name, , description, spec, notes, extra]) => [name, rowSchema(description, spec, notes, extra)])),
    {
        ActionDetail: ACTION_DETAIL, AddressInfo: ADDRESS_INFO, Block: BLOCK, Checkpoint: CHECKPOINT,
        Contract: CONTRACT, ExplorerStatus: EXPLORER_STATUS,
        DeployChunkGroup: {
            type: 'object',
            required: ['source', 'code_hash', 'consumed', 'consuming_action_index',
                'assembler_action_index', 'carriers'],
            properties: {
                source: { type: 'string' },
                code_hash: { type: 'string', pattern: '^[0-9a-f]{64}$' },
                consumed: { type: 'boolean' },
                consuming_action_index: { type: ['integer', 'null'] },
                assembler_action_index: { type: ['integer', 'null'] },
                carriers: { type: 'array', items: { type: 'object' } },
            },
        },
        AddressTabCounts: countBody('Visible address-page tab totals',
            ['credits', 'debits', 'escrows', 'executions', 'fees', 'sends']),
        ExecutionDetail: EXECUTION_DETAIL,
        GovernanceStats: GOVERNANCE_STATS, GovernanceTimelineItem: GOVERNANCE_TIMELINE_ITEM,
        History: HISTORY, Holder: HOLDER, HolderRow: rowSchema('One holder of a token',
            'address:s cursor_address_id:D cursor_balance_id:D amount:s'), HomeResponse: HOME,
        Market: MARKET, MarketHistory: MARKET_HISTORY, MarketOrder: MARKET_ORDER, Orderbook: ORDERBOOK,
        Token: TOKEN,
        TokenTabCounts: countBody('Visible token-page tab totals',
            ['history', 'holders', 'issues', 'mints', 'sends']),
        Transaction: TRANSACTION, TxState: TX_STATE, PendingResponse: PENDING_RESPONSE,
    });

// db method -> row schema of its paged list body.
const ROW_SCHEMAS = Object.assign(Object.fromEntries(ROWS.map(([name, method]) => [method, name])), {
    getHistory: 'History', getMarkets: 'Market', getMarketHistory: 'MarketHistory', getMarketOrders: 'MarketOrder',
});

// db method -> extra top-level fields its list body carries.
const LIST_EXTRAS = {
    getBalances: { address: { type: ['string', 'null'], description: 'The queried address, echoed when it is address-shaped' } },
    getMarkets: STRING_TOTAL, getMarketHistory: STRING_TOTAL, getMarketOrders: STRING_TOTAL,
};

// db method -> component schema of its whole 200 body.
const BODY_SCHEMAS = {
    getAction: 'ActionDetail', getAddress: 'AddressInfo', getAddressCounts: 'AddressTabCounts',
    getBlock: 'Block', getContract: 'Contract', getHolders: 'Holder',
    getExecution: 'ExecutionDetail', getGovernanceStats: 'GovernanceStats', getOrderbook: 'Orderbook',
    getStatus: 'ExplorerStatus', getToken: 'Token', getTxState: 'TxState', getPending: 'PendingResponse',
    getTokenCounts: 'TokenTabCounts', getTransaction: 'Transaction',
    getDeployChunkGroup: 'DeployChunkGroup',
};

// The next-page cursor a keyset-paged list carries beside total and data.
const KEYSET_CURSOR_PATTERN = '^(?:[0-9]+|\\[(?:[0-9]+|"[^"]*")(?:,(?:[0-9]+|"[^"]*"))+\\])$';
const KEYSET_FIELDS = {
    next_after: { type: 'string', pattern: KEYSET_CURSOR_PATTERN, description: 'On an `after` page, or an ascending first page: the scalar or JSON-array cursor farthest up the walk, to pass as `after` for the next page. Absent on an empty page' },
    next_before: { type: 'string', pattern: KEYSET_CURSOR_PATTERN, description: 'On a `before` page, or a descending first page: the scalar or JSON-array cursor farthest down the walk, to pass as `before` for the next page. Absent on an empty page' },
};

// The typed 200 schema for a route calling `method`, or null for the generic one;
// `extra` adds body fields the caller knows the route carries (the keyset cursor).
function responseSchema(method, extra) {
    if (BODY_SCHEMAS[method]) return { $ref: '#/components/schemas/' + BODY_SCHEMAS[method] };
    if (ROW_SCHEMAS[method]) return listBody(ROW_SCHEMAS[method], Object.assign({}, LIST_EXTRAS[method], extra));
    return null;
}

// db method -> columns its reader selects only when the replica carries their source table.
const OPTIONAL_COLUMNS = { getLists: ['name', 'description'] };

const POST_PASS_COLUMNS = {
    getContracts: ['meta', 'owner_withdraw'],
    getDispensers: ['escrow_remaining', 'current_status', 'price_stale', 'current_expiration', 'payment_limits', 'closing'],
    getDispenses: ['status_reason'],
};

const POST_PASS_DROPPED = { getContracts: ['meta_json'] };

module.exports = { COMPONENT_SCHEMAS, ROW_SCHEMAS, BODY_SCHEMAS, KEYSET_FIELDS, OPTIONAL_COLUMNS,
    POST_PASS_COLUMNS, POST_PASS_DROPPED, responseSchema };
