// Copyright © 2025–2026 Dankest, LLC
// Based on XChain Platform by Dankest, LLC – https://dankest.llc
//
// SPDX-License-Identifier: AGPL-3.0-or-later
//
// This file is part of XChain Platform. Licensed under the GNU Affero
// General Public License v3.0 or later; see LICENSE.md. A commercial
// license (without AGPL source-disclosure terms) is available -
// contact legal@dankest.llc.

import {
    Activity, Anchor, ArrowDownToLine, ArrowUpFromLine, BadgeCheck, BadgeDollarSign,
    BadgeX, Banknote, Blocks, Box, Cable, ChartCandlestick,
    ChartNoAxesCombined, CircleDollarSign, CircleGauge, CircleOff, CirclePlus, CircleX,
    ClipboardPenLine, Clock3, Code2, Coins, Combine, Dices, DollarSign, Droplets,
    FileCheck2, FileX2, Files, Flame, Gauge, Gem, Gift, GitCompareArrows,
    Hammer, HandCoins, Handshake, History, Landmark, Layers3, Link, List, ListChecks,
    LockKeyhole, MapPin, MessageSquare, Moon, Network, PackageOpen, Pencil, Play,
    Power, Radio, ReceiptText, Repeat2, Route, Send, ServerCog,
    Settings2, ShieldAlert, ShieldCheck, ShoppingCart, Store, Timer, Undo2, Users,
    Vote, WalletCards, Waves, Waypoints,
} from 'lucide-react';

export const DATA_MENU = {
    history: { label: 'History', path: 'history', icon: History },
    groups: [
        {
            label: 'Token Lifecycle',
            icon: Coins,
            items: [
                { label: 'Tokens', path: 'tokens', icon: Coins },
                { label: 'Collectibles', path: 'collectibles', icon: Gem },
                { label: 'Issues', path: 'issues', icon: CirclePlus },
                { label: 'Mints', path: 'mints', icon: Hammer },
                { label: 'Destroys', path: 'destroys', icon: Flame },
                { label: 'Callbacks', path: 'callbacks', icon: Undo2 },
            ],
        },
        {
            label: 'Smart Contracts',
            icon: Code2,
            items: [
                { label: 'Contracts', path: 'contracts', icon: Code2 },
                { label: 'Deploy Chunks', path: 'deploy_chunks', icon: PackageOpen },
                { label: 'Executions', path: 'executions', icon: Play },
                { label: 'Deposits', path: 'deposits', icon: ArrowDownToLine },
                { label: 'Withdrawals', path: 'withdrawals', icon: ArrowUpFromLine },
            ],
        },
        {
            label: 'Oracles',
            icon: ChartNoAxesCombined,
            items: [
                { label: 'Prices', path: 'prices', icon: DollarSign },
                { label: 'Oracle Prices', path: 'oracle_prices', icon: ChartNoAxesCombined },
                { label: 'Price Rounds', path: 'price_snapshots', icon: Timer },
                { label: 'Attestations', path: 'attestations', icon: BadgeCheck },
                { label: 'Anchors', path: 'anchors', icon: Anchor },
            ],
        },
        {
            label: 'Governance',
            icon: Landmark,
            items: [
                { label: 'Overview', path: 'governance', icon: Landmark },
                { label: 'Polls', path: 'polls', icon: ListChecks },
                { label: 'Ballots', path: 'votes', icon: Vote },
                { label: 'Vote Delegations', path: 'vote_delegations', icon: Users },
                { label: 'Governance Proposals', path: 'governance_proposals', icon: FileCheck2 },
                { label: 'Governance Votes', path: 'governance_votes', icon: Vote },
            ],
        },
        {
            label: 'Transfers',
            icon: Send,
            items: [
                { label: 'Sends', path: 'sends', icon: Send },
                { label: 'Sweeps', path: 'sweeps', icon: Waves },
                { label: 'Airdrops', path: 'airdrops', icon: Gift },
                { label: 'Dividends', path: 'dividends', icon: HandCoins },
            ],
        },
        {
            label: 'Network',
            icon: Network,
            items: [
                { label: 'P2P Peers', path: 'peers', icon: Waypoints },
                { label: 'Consensus State', path: 'consensus_state', icon: Handshake },
                { label: 'Config Oracle', path: 'configs', icon: Settings2 },
                { label: 'Node Telemetry', path: 'telemetry_pings', icon: Activity },
            ],
        },
        {
            label: 'Data & Communications',
            icon: Radio,
            items: [
                { label: 'Broadcasts', path: 'broadcasts', icon: Radio },
                { label: 'Messages', path: 'messages', icon: MessageSquare },
                { label: 'Files', path: 'files', icon: Files },
            ],
        },
        {
            label: 'Cross-Chain',
            icon: Cable,
            items: [
                { label: 'Cross-Chain Calls', path: 'xcalls', icon: Cable },
                { label: 'Cross-Chain Matches', path: 'cross_chain_matches', icon: GitCompareArrows },
                { label: 'Cross-Chain Settlements', path: 'cross_chain_settlements', icon: Handshake },
            ],
        },
        {
            label: 'Orders',
            icon: ShoppingCart,
            items: [
                { label: 'Markets', path: 'markets', icon: ChartCandlestick },
                { label: 'Orders', path: 'orders', icon: ShoppingCart },
                { label: 'Order Matches', path: 'order_matches', icon: Handshake },
                { label: 'Order Expirations', path: 'order_expires', icon: Clock3 },
                { label: 'Order Cancellations', path: 'order_cancels', icon: CircleX },
                { label: 'Order Edits', path: 'order_edits', icon: Pencil },
            ],
        },
        {
            label: 'Swaps',
            icon: Repeat2,
            items: [
                { label: 'Swaps', path: 'swaps', icon: Repeat2 },
                { label: 'Swap Matches', path: 'swap_matches', icon: Handshake },
                { label: 'Swap Expirations', path: 'swap_expires', icon: Clock3 },
                { label: 'Swap Cancellations', path: 'swap_cancels', icon: BadgeX },
                { label: 'Swap Edits', path: 'swap_edits', icon: Pencil },
            ],
        },
        {
            label: 'Dispensers',
            icon: Droplets,
            items: [
                { label: 'Dispensers', path: 'dispensers', icon: Store },
                { label: 'Dispenses', path: 'dispenses', icon: Droplets },
                { label: 'Dispenser Expirations', path: 'dispenser_expires', icon: Clock3 },
                { label: 'Dispenser Closes', path: 'dispenser_closes', icon: Power },
                { label: 'Dispenser Cancellations', path: 'dispenser_cancels', icon: CircleOff },
                { label: 'Dispenser Edits', path: 'dispenser_edits', icon: Pencil },
            ],
        },
        {
            label: 'Coinpay',
            icon: WalletCards,
            items: [
                { label: 'Coinpay Obligations', path: 'coinpay_obligations', icon: ReceiptText },
                { label: 'Coinpay Settlements', path: 'coinpays', icon: BadgeDollarSign },
                { label: 'Coinpay Expirations', path: 'coinpay_expires', icon: Clock3 },
            ],
        },
        {
            label: 'Staking',
            icon: LockKeyhole,
            items: [
                { label: 'Stakes', path: 'stakes', icon: LockKeyhole },
                { label: 'Unstakes', path: 'unstakes', icon: Undo2 },
                { label: 'Delegations', path: 'delegations', icon: Users },
                { label: 'Contract Delegations', path: 'contract_delegations', icon: Code2 },
                { label: 'Delegation Revocations', path: 'delegation_revocations', icon: FileX2 },
                { label: 'Reward Claims', path: 'collects', icon: Gift },
                { label: 'Contract Stakes', path: 'contract_stakes', icon: LockKeyhole },
                { label: 'Contract Unstakes', path: 'contract_unstakes', icon: Undo2 },
            ],
        },
        {
            label: 'Validators & Consensus',
            icon: ShieldCheck,
            items: [
                { label: 'Validators', path: 'validators', icon: ShieldCheck },
                { label: 'Validator Capabilities', path: 'validator_capabilities', icon: BadgeCheck },
                { label: 'Capability Snapshots', path: 'capability_snapshots', icon: Gauge },
                { label: 'State Checkpoints', path: 'checkpoints', icon: MapPin },
                { label: 'Reorg History', path: 'reorgs', icon: Route },
                { label: 'Validator Rewards', path: 'rewards', icon: BadgeDollarSign },
                { label: 'Full-Node Verifications', path: 'full_node_verifications', icon: ServerCog },
                { label: 'Slash Events', path: 'slash_events', icon: ShieldAlert },
                { label: 'Capability Slashes', path: 'capability_slash_events', icon: BadgeX },
                { label: 'Slash Proposals', path: 'slash_proposals', icon: ClipboardPenLine },
                { label: 'Attestation Validator Stats', path: 'attest_validator_stats', icon: CircleGauge },
            ],
        },
        {
            label: 'Utility',
            icon: Box,
            items: [
                { label: 'Blocks', path: 'blocks', icon: Blocks },
                { label: 'Actions', path: 'actions', icon: Activity },
                { label: 'Mempool', path: 'mempool', icon: Layers3 },
                { label: 'Addresses', path: 'addresses', icon: MapPin },
                { label: 'Lists', path: 'lists', icon: List },
                { label: 'Links', path: 'links', icon: Link },
                { label: 'Batches', path: 'batches', icon: Combine },
                { label: 'Sleeps', path: 'sleeps', icon: Moon },
                { label: 'Fees', path: 'fees', icon: Banknote },
                { label: 'Controller Bindings', path: 'controllers', icon: Settings2 },
            ],
        },
        {
            label: 'Betting',
            icon: Dices,
            items: [
                { label: 'Markets', path: 'bet_feeds', icon: ChartCandlestick },
                { label: 'Bets', path: 'bets', icon: CircleDollarSign },
            ],
        },
    ],
};

export const DATA_MENU_ITEM_COUNT = 1 + DATA_MENU.groups.reduce(
    (total, group) => total + group.items.length,
    0,
);
