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
    Activity, ArrowDownToLine, ArrowLeftRight, ArrowUpFromLine, BadgeDollarSign,
    BookOpen, CirclePlus, Code2, Droplets, FileCode, Files, Flame, FolderOpen, Gift,
    Hammer, HandCoins, Handshake, History, Landmark, LayoutDashboard, Link,
    ListChecks, LockKeyhole, MapPin, MessageSquare, Moon, PackageOpen, Play, Radio,
    ReceiptText, Repeat2, Send, ShoppingCart, Store, Undo2, Users, Vote,
    WalletCards, Waves,
} from 'lucide-react';

export const ADDRESS_TAB_GROUPS = Object.freeze([
    Object.freeze({
        group: 'overview',
        groupLabel: 'Overview',
        groupIcon: LayoutDashboard,
    }),
    Object.freeze({
        group: 'ledger',
        groupLabel: 'Ledger',
        groupIcon: BookOpen,
    }),
    Object.freeze({
        group: 'activity',
        groupLabel: 'Activity',
        groupIcon: Activity,
    }),
    Object.freeze({
        group: 'trading',
        groupLabel: 'Trading',
        groupIcon: ArrowLeftRight,
    }),
    Object.freeze({
        group: 'staking-governance',
        groupLabel: 'Staking and governance',
        groupIcon: Landmark,
    }),
    Object.freeze({
        group: 'contracts',
        groupLabel: 'Contracts',
        groupIcon: FileCode,
    }),
    Object.freeze({
        group: 'content',
        groupLabel: 'Content',
        groupIcon: FolderOpen,
    }),
]);

const GROUPS = Object.freeze(Object.fromEntries(
    ADDRESS_TAB_GROUPS.map((group) => [group.group, group]),
));

function tab(key, label, icon, group) {
    return Object.freeze(Object.defineProperty(
        { key, label, ...group },
        'icon',
        { value: icon },
    ));
}

const visible = Object.freeze([
    tab('balances', 'Balances', WalletCards, GROUPS.overview),
    tab('history', 'History', History, GROUPS.overview),
    tab('debits', 'Debits', ArrowUpFromLine, GROUPS.ledger),
    tab('credits', 'Credits', ArrowDownToLine, GROUPS.ledger),
    tab('fees', 'Fees', ReceiptText, GROUPS.ledger),
    tab('executions', 'Executions', Play, GROUPS.contracts),
    tab('sends', 'Sends', Send, GROUPS.activity),
    tab('escrows', 'Escrows', LockKeyhole, GROUPS.ledger)
]);

const more = Object.freeze([
    tab('mints', 'Mints', Hammer, GROUPS.activity),
    tab('issues', 'Issues', CirclePlus, GROUPS.activity),
    tab('batches', 'Batches', PackageOpen, GROUPS.activity),
    tab('dividends', 'Dividends', HandCoins, GROUPS.activity),
    tab('dispensers', 'Dispensers', Store, GROUPS.trading),
    tab('orders', 'Orders', ShoppingCart, GROUPS.trading),
    tab('destroys', 'Destroys', Flame, GROUPS.activity),
    tab('dispenses', 'Dispenses', Droplets, GROUPS.trading),
    tab('messages', 'Messages', MessageSquare, GROUPS.content),
    tab('airdrops', 'Airdrops', Gift, GROUPS.activity),
    tab('broadcasts', 'Broadcasts', Radio, GROUPS.content),
    tab('links', 'Links', Link, GROUPS.content),
    tab('lists', 'Lists', ListChecks, GROUPS.content),
    tab('stakes', 'Stakes', LockKeyhole, GROUPS['staking-governance']),
    tab('delegations', 'Delegations', Users, GROUPS['staking-governance']),
    tab('rewards', 'Rewards', BadgeDollarSign, GROUPS['staking-governance']),
    tab('order_matches', 'Order matches', Handshake, GROUPS.trading),
    tab('sleeps', 'Sleeps', Moon, GROUPS.activity),
    tab('swaps', 'Swaps', Repeat2, GROUPS.trading),
    tab('votes', 'Votes', Vote, GROUPS['staking-governance']),
    tab('contracts', 'Contracts', Code2, GROUPS.contracts),
    tab('callbacks', 'Callbacks', Undo2, GROUPS.activity),
    tab('sweeps', 'Sweeps', Waves, GROUPS.activity),
    tab('files', 'Files', Files, GROUPS.content),
    tab('addresses', 'Addresses', MapPin, GROUPS.content)
]);

export const ADDRESS_TABS = Object.freeze({ visible, more });

export function addressEndpoint(key) {
    const suffix = key
        .split('_')
        .map((part) => part.charAt(0).toUpperCase() + part.slice(1))
        .join('');

    return `address${suffix}`;
}
