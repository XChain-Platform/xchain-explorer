// Copyright © 2025–2026 Dankest, LLC
// Based on XChain Platform by Dankest, LLC – https://dankest.llc
//
// SPDX-License-Identifier: AGPL-3.0-or-later
//
// This file is part of XChain Platform. Licensed under the GNU Affero
// General Public License v3.0 or later; see LICENSE.md. A commercial
// license (without AGPL source-disclosure terms) is available -
// contact legal@dankest.llc.

import { ArrowLeftRight, Blocks, Code, Network } from 'lucide-react';

export const TASK_MENUS = [
    {
        key: 'blockchain',
        label: 'Blockchain',
        icon: Blocks,
        note: 'Blocks, actions, tokens and transfers',
        featured: [
            { group: 'Token Lifecycle', item: 'Tokens', note: 'Every token issued' },
            { group: 'Utility', item: 'Actions', note: 'Every action recorded' },
            { group: 'Utility', item: 'Blocks', note: 'Every indexed block' },
            { group: 'Utility', item: 'Addresses', note: 'Every address seen' },
        ],
        columns: [
            ['History', 'Utility'],
            ['Token Lifecycle', 'Transfers'],
        ],
    },
    {
        key: 'trade',
        label: 'Trade',
        icon: ArrowLeftRight,
        note: 'Orders, swaps, dispensers and bets',
        featured: [
            { group: 'Orders', item: 'Markets', note: 'Every trading pair' },
            { group: 'Orders', item: 'Orders', note: 'Every order placed' },
            { group: 'Swaps', item: 'Swaps', note: 'Every swap offer' },
            { group: 'Dispensers', item: 'Dispensers', note: 'Every dispenser' },
        ],
        columns: [
            ['Orders', 'Swaps'],
            ['Dispensers', 'Coinpay'],
            ['Cross-Chain', 'Betting'],
        ],
    },
    {
        key: 'network',
        label: 'Network',
        icon: Network,
        note: 'Validators, staking and governance',
        featured: [
            { group: 'Validators & Consensus', item: 'Validators', note: 'Every validator' },
            { group: 'Staking', item: 'Stakes', note: 'Every stake' },
            {
                group: 'Governance',
                item: 'Overview',
                label: 'Governance',
                note: 'Polls and proposals side by side',
            },
            {
                group: 'Validators & Consensus',
                item: 'Validator Rewards',
                note: 'Rewards paid to validators',
            },
        ],
        columns: [
            ['Validators & Consensus'],
            ['Staking', 'Network'],
            ['Governance'],
        ],
    },
    {
        key: 'developers',
        label: 'Developers',
        icon: Code,
        note: 'Contracts, oracles, data and the API',
        featured: [
            { group: 'API', item: 'API', note: 'The Explorer API' },
            { group: 'Smart Contracts', item: 'Contracts', note: 'Every deployed contract' },
            {
                group: 'Smart Contracts',
                item: 'Executions',
                note: 'Every contract execution',
            },
            { group: 'Oracles', item: 'Prices', note: 'Token prices' },
        ],
        columns: [
            ['Smart Contracts', 'Data & Communications'],
            ['Oracles', 'API'],
        ],
    },
];
