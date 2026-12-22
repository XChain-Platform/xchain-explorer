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
    Anchor, ArrowDownToLine, ArrowUpFromLine, BadgeCheck, BadgeDollarSign,
    BadgeX, Cable, CircleDollarSign, CircleDot, CircleOff, CirclePlus, Clock3,
    Code2, Combine, DollarSign, Droplets, Files, Flame, Gift, Hammer, HandCoins,
    Handshake, Link, List, ListChecks, LockKeyhole, MessageSquare, Moon, Pencil,
    Play, Power, Radio, Repeat2, Send, ServerCog, Settings2, ShieldAlert,
    ShieldCheck, ShoppingCart, Store, Undo2, Users, Vote, Waves,
} from 'lucide-react';

export const ACTION_ICONS = Object.freeze({
    ADDRESS: Settings2,
    AIRDROP: Gift,
    ANCHOR: Anchor,
    ATTEST: BadgeCheck,
    BATCH: Combine,
    BET: CircleDollarSign,
    BET_EDIT: Pencil,
    BET_EXPIRE: Clock3,
    BROADCAST: Radio,
    CALLBACK: Undo2,
    COINPAY: BadgeDollarSign,
    COINPAY_EXPIRE: Clock3,
    COLLECT: Gift,
    CONTRACT: Code2,
    CROSS_SETTLE: Handshake,
    DELEGATE: Users,
    DEPLOY: Code2,
    DEPOSIT: ArrowDownToLine,
    DESTROY: Flame,
    DISPENSE: Droplets,
    DISPENSER: Store,
    DISPENSER_CANCEL: CircleOff,
    DISPENSER_CLOSE: Power,
    DISPENSER_EDIT: Pencil,
    DISPENSER_EXPIRE: Clock3,
    DIVIDEND: HandCoins,
    EXECUTE: Play,
    FILE: Files,
    ISSUE: CirclePlus,
    LINK: Link,
    LIST: List,
    LIST_SHARE: ListChecks,
    MESSAGE: MessageSquare,
    MINT: Hammer,
    NODEPROOF: ServerCog,
    ORDER: ShoppingCart,
    ORDER_CANCEL: BadgeX,
    ORDER_EDIT: Pencil,
    ORDER_EXPIRE: Clock3,
    ORDER_MATCH: Handshake,
    PRICE: DollarSign,
    ROLLCALL: ShieldCheck,
    SEND: Send,
    SLASH: ShieldAlert,
    SLEEP: Moon,
    STAKE: LockKeyhole,
    SWAP: Repeat2,
    SWAP_CANCEL: BadgeX,
    SWAP_EDIT: Pencil,
    SWAP_EXPIRE: Clock3,
    SWAP_MATCH: Handshake,
    SWEEP: Waves,
    UNSTAKE: Undo2,
    VOTE: Vote,
    WITHDRAW: ArrowUpFromLine,
    XBRIDGE: Cable,
    XCALL: Cable,
    XEXEC: Play,
    XPOLICY: ShieldCheck,
});

export function normalizeActionType(value) {
    if (value && typeof value === 'object') {
        return normalizeActionType(
            value.action ?? value.primary_action?.action ?? value.message_type ?? value.type,
        );
    }
    return String(value ?? '')
        .trim()
        .replaceAll('-', '_')
        .replaceAll(' ', '_')
        .toUpperCase();
}

export function actionIcon(value) {
    return ACTION_ICONS[normalizeActionType(value)] ?? CircleDot;
}

export function ActionIcon({ action, ...props }) {
    const type = normalizeActionType(action);
    const Icon = actionIcon(type);
    return <Icon data-action-icon={type || 'UNKNOWN'} {...props} />;
}
