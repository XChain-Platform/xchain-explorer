// Copyright (c) 2025-2026 Dankest, LLC
// Based on XChain Platform by Dankest, LLC - https://dankest.llc
//
// SPDX-License-Identifier: AGPL-3.0-or-later
//
// This file is part of XChain Platform. Licensed under the GNU Affero
// General Public License v3.0 or later; see LICENSE.md. A commercial
// license (without AGPL source-disclosure terms) is available -
// contact legal@dankest.llc.

import { AddressText } from '@xchain-wallet/core/ui/AddressText.jsx';
import { fieldLink, pageOf } from './fieldLinks.js';

const ONE_LINE = Object.freeze({
    display: 'block',
    minWidth: 0,
    overflow: 'hidden',
    textOverflow: 'ellipsis',
    whiteSpace: 'nowrap',
});

/** One value of a detail row as a link that keeps to its line. */
export function FieldLink({ link, value, className }) {
    const text = String(value);
    if (link.kind === 'address' || link.kind === 'hash') {
        return (
            <a className={className} href={link.href} title={text} style={{ display: 'block', minWidth: 0 }}>
                <AddressText address={text} />
            </a>
        );
    }
    return <a href={link.href} title={text} style={link.kind === 'token' ? ONE_LINE : undefined}>{text}</a>;
}

/** The words for one field of a record, as a link where the field leads to a page. */
export function fieldText(name, record, coin, words = String) {
    const value = record?.[name];
    if (value === null || value === undefined || value === '') return null;
    const link = fieldLink(name, value, { coin, records: [record] });
    return link ? <a href={link.href}>{words(value)}</a> : words(value);
}

/** An amount with the name of its token, which leads to the token on its chain. */
export function AmountOf({ amount, tickKey, coinKey = null, record, coin }) {
    const tick = record[tickKey];
    const own = typeof tick === 'string' && tick !== '';
    const name = own ? tick : record[coinKey];
    if (!name) return amount;
    return <>{amount} {own ? fieldText(tickKey, record, coin) : name}</>;
}

/** Words that lead to the page of one thing, or the bare words where there is no such page. */
export function PageLink({ kind, value, coin, children }) {
    const href = pageOf(kind, value, coin);
    return href ? <a href={href}>{children}</a> : children;
}
