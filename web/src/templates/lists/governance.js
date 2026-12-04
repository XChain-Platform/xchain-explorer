// Copyright © 2025-2026 Dankest, LLC
// SPDX-License-Identifier: AGPL-3.0-or-later

import { FileCheck2, ListChecks, Users, Vote } from 'lucide-react';

import {
    addressCell,
    amountCell,
    blockCell,
    textCell,
    timeCell,
    tokenCell,
} from '../../lists/cells.jsx';

const columns = (...definitions) => Object.freeze(definitions.map(Object.freeze));

function optionLabel(index, encodedOptions) {
    if (index === null || index === undefined || index === '') return null;
    let options = encodedOptions;
    if (typeof options === 'string') {
        try {
            options = JSON.parse(options);
        } catch {
            options = null;
        }
    }
    const label = Array.isArray(options) ? options[index] : null;
    return label === null || label === undefined ? String(index) : `${index}: ${label}`;
}

function pollWinner(row) {
    return optionLabel(row.winning_option, row.options);
}

function ballotChoice(row) {
    return optionLabel(row.choice, row.poll_options);
}

function bindingLabel(row) {
    return row.callback_contract_index === null || row.callback_contract_index === undefined
        ? null
        : 'Binding';
}

function contractHref(_value, row, { coin } = {}) {
    if (row.callback_contract_index === null || row.callback_contract_index === undefined) {
        return null;
    }
    return `/${encodeURIComponent(coin ?? '')}/contract/${encodeURIComponent(row.callback_contract_index)}`;
}

function proposalHref(value, _row, { coin } = {}) {
    if (value === null || value === undefined || value === '') return null;
    return `/${encodeURIComponent(coin ?? '')}/governance_votes/${encodeURIComponent(value)}/proposal`;
}

export const configs = Object.freeze([
    Object.freeze({
        path: 'polls',
        endpoint: 'polls',
        icon: ListChecks,
        title: 'Polls',
        multiChain: true,
        columns: columns(
            blockCell('Block'),
            timeCell('Time'),
            addressCell('Creator', 'source'),
            tokenCell('Token', 'tick'),
            textCell('Question', 'question'),
            textCell('Status', 'poll_status'),
            blockCell('Closes', 'end_block'),
            { label: 'Binding', field: bindingLabel, link: contractHref },
            { label: 'Winner', field: pollWinner },
        ),
    }),
    Object.freeze({
        path: 'votes',
        endpoint: 'votes',
        icon: Vote,
        title: 'Ballots',
        multiChain: true,
        columns: columns(
            blockCell('Block'),
            timeCell('Time'),
            addressCell('Voter', 'source'),
            { label: 'Poll', field: 'poll_index', format: 'int', link: 'action' },
            { label: 'Choice', field: ballotChoice },
            amountCell('Share', 'share'),
        ),
    }),
    Object.freeze({
        path: 'vote_delegations',
        endpoint: 'voteDelegations',
        icon: Users,
        title: 'Vote Delegations',
        multiChain: true,
        columns: columns(
            blockCell('Block'),
            timeCell('Time'),
            tokenCell('Tick', 'tick'),
            addressCell('Delegator', 'delegator'),
            addressCell('Delegate', 'delegate'),
        ),
    }),
    Object.freeze({
        path: 'governance_proposals',
        endpoint: 'governanceProposals',
        icon: FileCheck2,
        title: 'Governance Proposals',
        multiChain: true,
        columns: columns(
            { label: 'Proposal', field: 'proposal_id', link: proposalHref },
            textCell('Parameter', 'parameter'),
            textCell('Current', 'current_value'),
            textCell('Proposed', 'proposed_value'),
            textCell('Status', 'status'),
            timeCell('Voting Ends', 'voting_end'),
            blockCell('Activation', 'activation_block'),
            { label: 'Proposer', field: 'proposer_pubkey', format: 'short' },
        ),
    }),
    Object.freeze({
        path: 'governance_votes',
        endpoint: 'governanceVotes',
        icon: Vote,
        title: 'Governance Votes',
        multiChain: true,
        columns: columns(
            timeCell('Time', 'created_at'),
            { label: 'Proposal', field: 'proposal_id', link: proposalHref },
            { label: 'Voter', field: 'voter_pubkey', format: 'short' },
            textCell('Vote', 'vote'),
        ),
    }),
]);
