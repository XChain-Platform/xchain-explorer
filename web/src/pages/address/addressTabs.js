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
    ArrowDownToLine, ArrowUpFromLine, BadgeDollarSign, CirclePlus, Code2, Droplets,
    Files, Flame, Gift, Hammer, HandCoins, Handshake, History, Link, ListChecks,
    LockKeyhole, MapPin, MessageSquare, Moon, PackageOpen, Play, Radio, ReceiptText,
    Repeat2, Send, ShoppingCart, Store, Undo2, Users, Vote, WalletCards, Waves,
} from 'lucide-react';

function tab(key, label, icon) {
    return Object.freeze(Object.defineProperty({ key, label }, 'icon', { value: icon }));
}

const visible = Object.freeze([
    tab('balances', 'Balances', WalletCards),
    tab('history', 'History', History),
    tab('debits', 'Debits', ArrowUpFromLine),
    tab('credits', 'Credits', ArrowDownToLine),
    tab('fees', 'Fees', ReceiptText),
    tab('executions', 'Executions', Play),
    tab('sends', 'Sends', Send),
    tab('escrows', 'Escrows', LockKeyhole)
]);

const more = Object.freeze([
    tab('mints', 'Mints', Hammer),
    tab('issues', 'Issues', CirclePlus),
    tab('batches', 'Batches', PackageOpen),
    tab('dividends', 'Dividends', HandCoins),
    tab('dispensers', 'Dispensers', Store),
    tab('orders', 'Orders', ShoppingCart),
    tab('destroys', 'Destroys', Flame),
    tab('dispenses', 'Dispenses', Droplets),
    tab('messages', 'Messages', MessageSquare),
    tab('airdrops', 'Airdrops', Gift),
    tab('broadcasts', 'Broadcasts', Radio),
    tab('links', 'Links', Link),
    tab('lists', 'Lists', ListChecks),
    tab('stakes', 'Stakes', LockKeyhole),
    tab('delegations', 'Delegations', Users),
    tab('rewards', 'Rewards', BadgeDollarSign),
    tab('order_matches', 'Order matches', Handshake),
    tab('sleeps', 'Sleeps', Moon),
    tab('swaps', 'Swaps', Repeat2),
    tab('votes', 'Votes', Vote),
    tab('contracts', 'Contracts', Code2),
    tab('callbacks', 'Callbacks', Undo2),
    tab('sweeps', 'Sweeps', Waves),
    tab('files', 'Files', Files),
    tab('addresses', 'Addresses', MapPin)
]);

export const ADDRESS_TABS = Object.freeze({ visible, more });

export function addressEndpoint(key) {
    const suffix = key
        .split('_')
        .map((part) => part.charAt(0).toUpperCase() + part.slice(1))
        .join('');

    return `address${suffix}`;
}
