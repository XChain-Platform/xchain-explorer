// Copyright © 2025–2026 Dankest, LLC
// Based on XChain Platform by Dankest, LLC – https://dankest.llc
//
// SPDX-License-Identifier: AGPL-3.0-or-later
//
// This file is part of XChain Platform. Licensed under the GNU Affero
// General Public License v3.0 or later; see LICENSE.md. A commercial
// license (without AGPL source-disclosure terms) is available -
// contact legal@dankest.llc.

export const DATA_MENU = {
    history: { label: 'History', path: 'history' },
    groups: [
        {
            label: 'Token Lifecycle',
            items: [
                { label: 'Tokens', path: 'tokens' },
                { label: 'Collectibles', path: 'collectibles' },
                { label: 'Issues', path: 'issues' },
                { label: 'Mints', path: 'mints' },
                { label: 'Destroys', path: 'destroys' },
                { label: 'Callbacks', path: 'callbacks' },
            ],
        },
        {
            label: 'Smart Contracts',
            items: [
                { label: 'Contracts', path: 'contracts' },
                { label: 'Deploy Chunks', path: 'deploy_chunks' },
                { label: 'Executions', path: 'executions' },
                { label: 'Deposits', path: 'deposits' },
                { label: 'Withdrawals', path: 'withdrawals' },
            ],
        },
        {
            label: 'Oracles',
            items: [
                { label: 'Prices', path: 'prices' },
                { label: 'Oracle Prices', path: 'oracle_prices' },
                { label: 'Price Rounds', path: 'price_snapshots' },
                { label: 'Attestations', path: 'attestations' },
                { label: 'Anchors', path: 'anchors' },
            ],
        },
        {
            label: 'Governance',
            items: [
                { label: 'Overview', path: 'governance' },
                { label: 'Polls', path: 'polls' },
                { label: 'Ballots', path: 'votes' },
                { label: 'Vote Delegations', path: 'vote_delegations' },
                { label: 'Governance Proposals', path: 'governance_proposals' },
                { label: 'Governance Votes', path: 'governance_votes' },
            ],
        },
        {
            label: 'Transfers',
            items: [
                { label: 'Sends', path: 'sends' },
                { label: 'Sweeps', path: 'sweeps' },
                { label: 'Airdrops', path: 'airdrops' },
                { label: 'Dividends', path: 'dividends' },
            ],
        },
        {
            label: 'Network',
            items: [
                { label: 'P2P Peers', path: 'peers' },
                { label: 'Consensus State', path: 'consensus_state' },
                { label: 'Config Oracle', path: 'configs' },
                { label: 'Node Telemetry', path: 'telemetry_pings' },
            ],
        },
        {
            label: 'Data & Communications',
            items: [
                { label: 'Broadcasts', path: 'broadcasts' },
                { label: 'Messages', path: 'messages' },
                { label: 'Files', path: 'files' },
            ],
        },
        {
            label: 'Cross-Chain',
            items: [
                { label: 'Cross-Chain Calls', path: 'xcalls' },
                { label: 'Cross-Chain Matches', path: 'cross_chain_matches' },
                { label: 'Cross-Chain Settlements', path: 'cross_chain_settlements' },
            ],
        },
        {
            label: 'Trading',
            items: [
                { label: 'Markets', path: 'markets' },
                { label: 'Orders', path: 'orders' },
                { label: 'Order Matches', path: 'order_matches' },
                { label: 'Coinpay Obligations', path: 'coinpay_obligations' },
                { label: 'Coinpay Settlements', path: 'coinpays' },
                { label: 'Coinpay Expirations', path: 'coinpay_expires' },
                { label: 'Order Expirations', path: 'order_expires' },
                { label: 'Order Cancellations', path: 'order_cancels' },
                { label: 'Order Edits', path: 'order_edits' },
                { label: 'Swaps', path: 'swaps' },
                { label: 'Swap Matches', path: 'swap_matches' },
                { label: 'Swap Expirations', path: 'swap_expires' },
                { label: 'Swap Cancellations', path: 'swap_cancels' },
                { label: 'Swap Edits', path: 'swap_edits' },
                { label: 'Dispensers', path: 'dispensers' },
                { label: 'Dispenses', path: 'dispenses' },
                { label: 'Dispenser Expirations', path: 'dispenser_expires' },
                { label: 'Dispenser Closes', path: 'dispenser_closes' },
                { label: 'Dispenser Cancellations', path: 'dispenser_cancels' },
                { label: 'Dispenser Edits', path: 'dispenser_edits' },
            ],
        },
        {
            label: 'Staking',
            items: [
                { label: 'Stakes', path: 'stakes' },
                { label: 'Unstakes', path: 'unstakes' },
                { label: 'Delegations', path: 'delegations' },
                { label: 'Contract Delegations', path: 'contract_delegations' },
                { label: 'Delegation Revocations', path: 'delegation_revocations' },
                { label: 'Reward Claims', path: 'collects' },
                { label: 'Contract Stakes', path: 'contract_stakes' },
                { label: 'Contract Unstakes', path: 'contract_unstakes' },
            ],
        },
        {
            label: 'Validators & Consensus',
            items: [
                { label: 'Validators', path: 'validators' },
                { label: 'Validator Capabilities', path: 'validator_capabilities' },
                { label: 'Capability Snapshots', path: 'capability_snapshots' },
                { label: 'State Checkpoints', path: 'checkpoints' },
                { label: 'Reorg History', path: 'reorgs' },
                { label: 'Validator Rewards', path: 'rewards' },
                { label: 'Full-Node Verifications', path: 'full_node_verifications' },
                { label: 'Slash Events', path: 'slash_events' },
                { label: 'Capability Slashes', path: 'capability_slash_events' },
                { label: 'Slash Proposals', path: 'slash_proposals' },
                { label: 'Attestation Validator Stats', path: 'attest_validator_stats' },
            ],
        },
        {
            label: 'Utility',
            items: [
                { label: 'Blocks', path: 'blocks' },
                { label: 'Actions', path: 'actions' },
                { label: 'Mempool', path: 'mempool' },
                { label: 'Addresses', path: 'addresses' },
                { label: 'Lists', path: 'lists' },
                { label: 'Links', path: 'links' },
                { label: 'Batches', path: 'batches' },
                { label: 'Sleeps', path: 'sleeps' },
                { label: 'Fees', path: 'fees' },
                { label: 'Controller Bindings', path: 'controllers' },
            ],
        },
        {
            label: 'Betting',
            items: [
                { label: 'Markets', path: 'bet_feeds' },
                { label: 'Bets', path: 'bets' },
            ],
        },
    ],
};

export const DATA_MENU_ITEM_COUNT = 1 + DATA_MENU.groups.reduce(
    (total, group) => total + group.items.length,
    0,
);
