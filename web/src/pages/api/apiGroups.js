// Copyright © 2025–2026 Dankest, LLC
// Based on XChain Platform by Dankest, LLC – https://dankest.llc
//
// SPDX-License-Identifier: AGPL-3.0-or-later
//
// This file is part of XChain Platform. Licensed under the GNU Affero
// General Public License v3.0 or later; see LICENSE.md. A commercial
// license (without AGPL source-disclosure terms) is available -
// contact legal@dankest.llc.

import * as Lucide from 'lucide-react';
import {
    ArrowLeftRight,
    BadgeCheck,
    Box,
    ChartCandlestick,
    Coins,
    Dices,
    FileCode,
    History,
    Landmark,
    Lock,
    Network,
    ShieldCheck,
} from 'lucide-react';

const {
    File, FingerprintPattern, Milk, Receipt, Tag,
} = Lucide;

const HTTP_METHODS = new Set([
    'delete', 'get', 'head', 'options', 'patch', 'post', 'put', 'trace',
]);

const GROUPS = Object.freeze([
    ['Core', 'Blocks, actions, addresses, balances and search', Box],
    ['Tokens', 'Token detail, holders, issues, mints and collectibles', Coins],
    ['Action history', 'Every action type: sends, broadcasts, sweeps and more', History],
    ['Markets', 'Pairs, order books, orders, swaps and fills', ChartCandlestick],
    ['Dispensers', 'Dispensers and their dispenses', Milk],
    ['Contracts', 'Contracts, state, executions, deposits', FileCode],
    ['Staking', 'Stakes, validators, delegations, rewards', Lock],
    ['Prices', 'Oracle prices, snapshots, price history', Tag],
    ['Attestations', 'ATTEST requests, responses and stats', BadgeCheck],
    ['Cross-chain', 'Cross-chain matches, XCALL, bridges', ArrowLeftRight],
    ['Files', 'FILE actions and raw file bytes', File],
    ['Fees', 'Fee quotes and the fee schedule', Receipt],
    ['Checkpoints', 'Signed state checkpoints, anchors, reorgs', ShieldCheck],
    ['Governance', 'Proposals, polls, votes, delegations', Landmark],
    ['Network', 'Status, network stats, peers, config', Network],
    ['Betting', 'Bet markets, wagers, resolutions', Dices],
    ['Proofs', 'SPV proofs for balances, actions, state', FingerprintPattern],
].map(([name, description, icon]) => Object.freeze({ name, description, icon })));

const GROUP_BY_NAME = new Map(GROUPS.map((group) => [group.name, group]));

function operations(openapi) {
    const result = [];
    for (const pathItem of Object.values(openapi?.paths || {})) {
        if (!pathItem || typeof pathItem !== 'object') continue;
        for (const [method, operation] of Object.entries(pathItem)) {
            if (HTTP_METHODS.has(method.toLowerCase())) result.push(operation);
        }
    }
    return result;
}

export function endpointTotal(openapi) {
    return operations(openapi).length;
}

export function apiGroups(openapi) {
    const counts = new Map();
    for (const operation of operations(openapi)) {
        const tags = Array.isArray(operation?.tags) ? operation.tags : [];
        for (const tag of tags) {
            if (typeof tag !== 'string' || tag === '') continue;
            counts.set(tag, (counts.get(tag) || 0) + 1);
        }
    }

    const orderedNames = [
        ...GROUPS.map(({ name }) => name).filter((name) => counts.has(name)),
        ...counts.keys().filter((name) => !GROUP_BY_NAME.has(name)),
    ];
    return orderedNames.map((name) => {
        const known = GROUP_BY_NAME.get(name);
        return {
            name,
            count: counts.get(name),
            description: known?.description || '',
            icon: known?.icon || Box,
        };
    });
}
