// Copyright (c) 2025-2026 Dankest, LLC
// SPDX-License-Identifier: AGPL-3.0-or-later

// Recorded answers of every kind and version of action: every field in the Details
// that names an address, token, block, action, contract or transaction is a link.
import { cleanup, render } from '@testing-library/react';
import { afterEach, describe, expect, it } from 'vitest';

import { coinOnChain } from '../../src/api/networks.js';
import { isLinkField, refusedField, USER_PARTS } from '../../src/links/fieldLinks.js';
import { ActionPage } from '../../src/pages/action/ActionPage.jsx';
import { detailRows } from '../../src/pages/action/actionSheet.js';
import answers from '../fixtures/actionAnswers.json';

// Long after every recorded block that was ever going to be mined.
const NOW = 1830000000;

// Every other field of an action. A new field belongs here or in the map of links.
const PLAIN = new Set([
    'action', 'action_class', 'action_format', 'status', 'status_reason', 'timestamp', 'type', 'type_name', 'network',
    'chain', 'coin', 'coin1', 'coin2', 'a_chain', 'b_chain', 'src_chain', 'dest_chain', 'origin_chain', 'target_chain',
    'give_coin', 'get_coin', 'bridge_chains', 'fiat', 'fiat_code', 'version', 'meta', 'value', 'name', 'method',
    'method_name', 'callback_method', 'callback_params_json', 'params_json', 'contract_meta_name',
    'contract_meta_version', 'contract_status', 'api_version', 'error_message', 'publisher', 'signing_pubkey', 'pubkey',
    'amount', 'refund_amount', 'coin_amount', 'callback_amount', 'deposit_amount', 'give_amount', 'get_amount',
    'give_escrow', 'give_remaining', 'get_remaining', 'escrow_remaining', 'gas_escrow', 'gas_limit', 'gas_used',
    'broadcast_fee', 'bet_fee', 'oracle_fee', 'decimals', 'max_mint', 'max_supply', 'mint_supply', 'mint_address_max',
    'give_ownership', 'get_ownership', 'ownerships', 'balances', 'orders', 'swaps', 'dispensers', 'edit', 'unbind', 'linked_tokens_more',
    'lock_description', 'lock_max_mint', 'lock_max_supply', 'lock_mint', 'lock_mint_supply', 'lock_callback',
    'lock_mint_max', 'price_stale', 'protocol_generated', 'edit_resolution_active', 'fee_preference', 'bridge_kind',
    'bridge_pending', 'bridge_transfer_status', 'kind', 'min_depth', 'bet_kind', 'bet_status', 'feed_status', 'vote_kind',
    'poll_status', 'request_status', 'response_status', 'result_status', 'callback_result_status', 'validation_status',
    'assembly_status', 'snapshot_outcome', 'settlement_type', 'signers_scope', 'provider_id', 'redundancy',
    'tally_mode', 'weight_mode', 'quorum', 'quorum_met', 'min_voters', 'min_voters_met', 'min_vote_balance',
    'max_selections', 'total_voters', 'total_weight', 'winning_option', 'decided_early', 'choice', 'share', 'outcome',
    'resolve_outcome', 'encryption_method', 'encryption_key', 'sleeping', 'finalizing_view', 'emitted_action',
    // Times and spans.
    'bridge_effective_time', 'effective_time', 'deadline', 'expire_at', 'expiration', 'refund_window', 'cooldown_blocks',
    'batch_window_start', 'batch_window_end',
    // Counts, and places in a list.
    'tx_index', 'vout', 'position', 'chunk_index', 'total_chunks', 'code_part_length', 'batch_chunk_index',
    'batch_total_chunks', 'batch_row_count', 'section_count', 'section_index', 'emitted_count', 'carried_count',
    'first_seen_count', 'refund_count', 'cross_hops', 'round', 'round_count', 'round_number', 'batch_first_round',
    'batch_last_round', 'checkpoint_seq', 'policy_seq', 'tick_id', 'delegation_tick_id',
    // Fingerprints without a page.
    'request_id', 'call_id', 'match_id', 'transfer_id', 'snapshot_id', 'policy_hash', 'block_hash', 'ledger_hash',
    'actions_hash', 'contract_hash', 'code_hash', 'key_hash', 'response_hash', 'state_root', 'state_root_version',
    'block_merkle_root', 'block_merkle_version', 'batch_crc32',
]);
// Names that read like a link and are none: numbers of something else, and hashes of contents.
const LOOKS_LIKE_A_LINK = /(^|_)(address|source|destination|tick|block|action_index|contract_index|txid|tx_hash)$/;

// Blocks still to come, and things the answers themselves call unknown.
const TEXT_ON_PURPOSE = new Set([
    'TBTC 669 end_block', 'TBTC 223 target_contract_index',
]);

function fieldsOf(value, found = new Set()) {
    if (Array.isArray(value)) value.forEach((entry) => fieldsOf(entry, found));
    else if (value !== null && typeof value === 'object') {
        for (const [name, entry] of Object.entries(value)) {
            if (USER_PARTS.has(name)) continue;
            if (Array.isArray(entry) && entry.some((item) => item === null || typeof item !== 'object')) continue;
            if (entry !== null && typeof entry === 'object') fieldsOf(entry, found);
            else found.add(name);
        }
    }
    return found;
}

function draw({ coin, action }) {
    const view = render(
        <ActionPage
            coin={coin}
            index={action.action_index}
            now={NOW}
            data={{ miss: false, action, credits: [], debits: [], escrows: [] }}
        />,
    );
    return [...view.container.querySelectorAll('dt')].map((label) => ({
        label: label.textContent, value: label.nextElementSibling,
    }));
}

afterEach(cleanup);

describe('links in the Details of an action', () => {
    it('knows every field of every recorded action', () => {
        const unknown = answers.flatMap(({ action }) => [...fieldsOf(action)])
            .filter((name) => !isLinkField(name) && !PLAIN.has(name) && !/^(BTC|DOGE|LTC)$/.test(name));
        expect([...new Set(unknown)]).toEqual([]);
        expect([...PLAIN].filter((name) => LOOKS_LIKE_A_LINK.test(name) || isLinkField(name))).toEqual([]);
    });

    it.each(answers.map((answer) => [
        `${answer.action.action} ${answer.action.action_format ?? ''} ${answer.coin} ${answer.action.action_index}`, answer,
    ]))('%s', (_title, answer) => {
        const { coin, action } = answer;
        const rows = draw(answer);
        const refused = refusedField(action);
        const names = detailRows(action).filter(({ name }) => isLinkField(name));
        for (const { name, label, value } of names) {
            const drawn = rows.filter((row) => row.label === label).map((row) => row.value);
            expect(drawn.length, name).toBeGreaterThan(0);
            const links = drawn.flatMap((element) => [...element.querySelectorAll('a[href]')]);
            const text = String(value);
            const nothing = text === '0' || text === 'BURN' || /^(BTC|DOGE|LTC)$/.test(text)
                || text === String(action.action_index);
            if (nothing || TEXT_ON_PURPOSE.has(`${coin} ${action.action_index} ${name}`)) continue;
            if (refused === name && !name.endsWith('action_index')) {
                expect(links, `${name} ${text} was refused`).toHaveLength(0);
                continue;
            }
            expect(links.length, `${name} ${text} is no link`).toBeGreaterThan(0);
            const [, page, , last] = links[0].getAttribute('href').split('/');
            expect([page, decodeURIComponent(last)], name).toEqual([
                expect.stringMatching(/^(T|R)?(BTC|DOGE|LTC)$/), text.replace(/^C:\w+:/, ''),
            ]);
        }
        expect(document.querySelectorAll('a a')).toHaveLength(0);
    });

    it.each([
        ['LIST', 'state', 'owner'], ['LIST', 'state', 'membership_action_index'], ['LIST', 'state', 'current_list'],
        ['LIST', null, 'list'], ['LIST', 'edits', 'address'], ['LIST', 'edits', 'tick'], ['LIST', 'edits', 'list_action_index'],
        ['AIRDROP', 'airdrops', 'tick'], ['AIRDROP', 'airdrops', 'list_action_index'],
        ['DESTROY', 'destroys', 'tick'], ['EXECUTE', 'emissions', 'action_index'],
        ['ANCHOR', 'sections', 'block_index'], ['ANCHOR', 'sections', 'snapshot_block'],
        ['BATCH', 'actions', 'action_index'],
        ['PRICE', 'rounds', 'btc_block_height'], ['XCALL', 'callback_delivery', 'callback_block_index'],
        ['XBRIDGE', 'bridge_transfer', 'dest_address'], ['XBRIDGE', 'bridge_transfer', 'snapshot_block'],
        ['XBRIDGE', 'bridge_settlement', 'src_action_index'], ['XPOLICY', 'policy_snapshot', 'origin_block'],
        ['XPOLICY', 'policy_snapshot', 'tick'],
    ])('links the nested field of %s: %s %s', (kind, part, field) => {
        let checked = 0;
        for (const answer of answers.filter(({ action }) => action.action === kind)) {
            const { action } = answer;
            const holders = part === null ? [action] : [action[part] ?? []].flat();
            const values = holders.flatMap((holder) => holder[field] ?? [])
                .map(String).filter((value) => value !== action.action_index);
            if (values.length === 0) continue;
            draw(answer);
            const targets = [...document.querySelectorAll('main section a[href], dd a[href], ol a[href], td a[href]')]
                .map((link) => decodeURIComponent(link.getAttribute('href').split('/')[3]));
            for (const value of values) expect(targets, `${action.action_index} ${field}`).toContain(value);
            checked += values.length;
            cleanup();
        }
        expect(checked).toBeGreaterThan(0);
    });

    it('leads each part of a cross-chain action to its own chain', () => {
        const pick = (kind, test) => answers.filter(({ action }) => action.action === kind && test(action));
        const target = (answer, label) => draw(answer).find((row) => row.label === label)
            ?.value.querySelector('a')?.getAttribute('href').split('/')[1];
        const pairs = [
            ['LINK', 'Coin2 action index', (action) => action.coin2],
            ['LINK', 'Coin1 action index', (action) => action.coin1],
            ['MESSAGE', 'Destination', (action) => action.coin],
            ['ROLLCALL', 'Epoch height', () => 'BTC'],
            ['ANCHOR', 'Snapshot block', () => 'BTC'],
        ];
        for (const [kind, label, chain] of pairs) {
            const found = pick(kind, (action) => refusedField(action) === null);
            expect(found.length, kind).toBeGreaterThan(0);
            for (const answer of found) {
                expect(target(answer, label), `${kind} ${label}`).toBe(coinOnChain(answer.coin, chain(answer.action)));
                cleanup();
            }
        }
    });
});
