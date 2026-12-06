// Copyright © 2025-2026 Dankest, LLC
// SPDX-License-Identifier: AGPL-3.0-or-later

import {
    Cable,
    Files,
    GitCompareArrows,
    Handshake,
    MessageSquare,
    Radio,
} from 'lucide-react';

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

function column(definition, field, options = {}) {
    return Object.freeze({ ...definition, field, ...options });
}

function columns(...definitions) {
    return Object.freeze(definitions);
}

function config(definition) {
    return Object.freeze(definition);
}

const BLOCK = () => column(blockCell('Block'), 'block_index', {
    format: 'int',
    link: 'block',
    numeric: true,
});
const TIME = () => column(timeCell('Time'), 'timestamp', { format: 'ago' });
const SOURCE = () => column(addressCell('Source', 'source'), 'source', { link: 'address' });

export const configs = Object.freeze([
    config({
        path: 'broadcasts',
        endpoint: 'broadcasts',
        multiChain: true,
        icon: Radio,
        title: 'Broadcasts',
        columns: columns(
            BLOCK(),
            TIME(),
            SOURCE(),
            column(textCell('Message', 'message'), 'message'),
            column(textCell('Value', 'value'), 'value'),
            column(textCell('Fee', 'fee'), 'fee'),
        ),
    }),
    config({
        path: 'messages',
        endpoint: 'messages',
        multiChain: true,
        icon: MessageSquare,
        title: 'Messages',
        columns: columns(
            BLOCK(),
            TIME(),
            SOURCE(),
            column(addressCell('Destination', 'destination'), 'destination', { link: 'address' }),
            column(textCell('Plaintext Message', 'plaintext_message'), 'plaintext_message'),
            column(textCell('Encrypted Message', 'encrypted_message'), 'encrypted_message'),
        ),
    }),
    config({
        path: 'files',
        endpoint: 'files',
        multiChain: true,
        icon: Files,
        title: 'Files',
        columns: columns(
            BLOCK(),
            TIME(),
            SOURCE(),
            column(textCell('Name', 'name'), 'name'),
            column(textCell('Type', 'type'), 'type'),
            column(textCell('Title', 'title'), 'title'),
        ),
    }),
    config({
        path: 'xcalls',
        endpoint: 'xcalls',
        multiChain: true,
        icon: Cable,
        title: 'Cross-Chain Calls',
        columns: columns(
            BLOCK(),
            TIME(),
            column(contractCell('Source Contract', 'contract_index'), 'contract_index', {
                format: 'int',
                link: 'contract',
                numeric: true,
            }),
            column(textCell('Target Chain', 'target_chain'), 'target_chain'),
            column(contractCell('Target Contract', 'target_contract_index'), 'target_contract_index', {
                format: 'int',
                numeric: true,
            }),
            column(textCell('Method', 'method'), 'method'),
            column(textCell('Status', 'request_status'), 'request_status'),
        ),
    }),
    config({
        path: 'cross_chain_matches',
        endpoint: 'crossChainMatches',
        icon: GitCompareArrows,
        title: 'Cross-Chain Matches',
        columns: columns(
            column(blockCell('Snapshot Block', 'snapshot_block'), 'snapshot_block', {
                format: 'int',
                link: 'block',
                numeric: true,
            }),
            column(textCell('Network', 'network'), 'network'),
            column(textCell('Match', 'match_id'), 'match_id', { format: 'short' }),
            column(textCell('A Chain', 'a_chain'), 'a_chain'),
            column(tokenCell('A Token', 'a_tick'), 'a_tick', { link: 'token' }),
            column(amountCell('A Amount', 'a_amount'), 'a_amount', {
                format: 'amount',
                numeric: true,
            }),
            column(textCell('B Chain', 'b_chain'), 'b_chain'),
            column(tokenCell('B Token', 'b_tick'), 'b_tick', { link: 'token' }),
            column(amountCell('B Amount', 'b_amount'), 'b_amount', {
                format: 'amount',
                numeric: true,
            }),
            column(textCell('Status', 'status'), 'status'),
        ),
    }),
    config({
        path: 'cross_chain_settlements',
        endpoint: 'crossChainSettlements',
        multiChain: true,
        icon: Handshake,
        title: 'Cross-Chain Settlements',
        columns: columns(
            BLOCK(),
            TIME(),
            column(textCell('Match', 'match_id'), 'match_id', { format: 'short' }),
            column(numberCell('Local Action', 'local_action_index'), 'local_action_index', {
                format: 'int',
                link: 'action',
                numeric: true,
            }),
        ),
    }),
]);
