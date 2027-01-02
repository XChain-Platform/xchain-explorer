// Copyright © 2025–2026 Dankest, LLC
// Based on XChain Platform by Dankest, LLC – https://dankest.llc
//
// SPDX-License-Identifier: AGPL-3.0-or-later
//
// This file is part of XChain Platform. Licensed under the GNU Affero
// General Public License v3.0 or later; see LICENSE.md. A commercial
// license (without AGPL source-disclosure terms) is available -
// contact legal@dankest.llc.

import { AddressText } from '@xchain-wallet/core/ui/AddressText.jsx';
import { Bed, Coins, Gauge, Info, Landmark, Printer, Recycle } from 'lucide-react';
import { ActionDetails } from '../actions/ActionDetails.jsx';
import { TokenIcon } from '../actions/TokenIcon.jsx';
import { actionDetails } from '../actions/details/index.js';
import { useFitSentence } from '../actions/useFitSentence.js';
import { currencyPrice, dispenserRowPath, neverOpened } from '../dispenser/dispenser.js';
import { ago, amt, date, int } from '../parts/format.js';
import partStyles from '../parts/parts.module.css';
import { fieldLink, isLinkField } from '../links/fieldLinks.js';
import { Tag } from '../parts/Tag.jsx';
import { addressPage, contractHref } from './addressHref.js';

const DASH = '–';

function tableCell(sentence) {
    return sentence.closest('td') ?? sentence;
}

export function FittedDetails({ coin, segments }) {
    const sentenceRef = useFitSentence({ getCell: tableCell });
    return <ActionDetails coin={coin} segments={segments} sentenceRef={sentenceRef} />;
}

function present(value) {
    return value !== null && value !== undefined && value !== '';
}

function valueOrDash(value, format = String) {
    return present(value) ? format(value) : DASH;
}

// Leads a value to the page of what its field names, with the same words.
function linkedText(key, row, { coin } = {}, text) {
    const link = fieldLink(key, row[key], { coin, records: [row] });
    return link ? <a href={link.href}>{text}</a> : text;
}

export function blockCell(label, key = 'block_index') {
    return {
        label,
        key,
        width: '7rem',
        render(row, index, { coin } = {}) {
            const value = row[key];
            if (!present(value)) return DASH;
            const text = int(value);
            if (!present(coin)) return text;
            if (isLinkField(key)) return linkedText(key, row, { coin }, text);
            const coinPath = encodeURIComponent(coin);
            const block = encodeURIComponent(value);
            return <a href={`/${coinPath}/block/${block}`}>{text}</a>;
        },
    };
}

function unixSeconds(value) {
    if (typeof value === 'number' || (typeof value === 'string' && value.trim() !== '' && Number.isFinite(Number(value)))) return value;
    const ms = typeof value === 'string' ? Date.parse(value) : Number.NaN;
    return Number.isFinite(ms) ? Math.floor(ms / 1000) : null;
}

export function timeCell(label, key = 'timestamp') {
    return {
        label,
        key,
        width: '8rem',
        render(row) {
            const raw = row[key];
            if (!present(raw)) return DASH;
            // Normalise ISO strings to unix seconds (ago/date expect seconds).
            const value = unixSeconds(raw);
            if (value === null) return DASH;
            return <time title={date(value)}>{ago(value)}</time>;
        },
    };
}

export function actionCell(label, key = 'action') {
    return {
        label,
        key,
        width: '13rem',
        render: (row) => valueOrDash(row[key]),
    };
}

export function detailsCell(label) {
    const key = 'details';
    return {
        label,
        key,
        wrap: true,
        render(row, index, context = {}) {
            if (!present(row.action)) return DASH;
            const coin = context.coin;
            const info = { ...row, ...(row.details ?? {}) };
            return (
                <FittedDetails
                    coin={coin}
                    segments={actionDetails(row.action, info, coin)}
                />
            );
        },
    };
}

export function addressCell(label, key) {
    return {
        label,
        key,
        render(row, index, context = {}) {
            const value = row[key];
            if (!present(value)) return DASH;
            const known = present(context.coin) && isLinkField(key);
            const href = known
                ? fieldLink(key, value, { coin: context.coin, records: [row] })?.href
                : addressPage(value, context.coin);
            if (!href) return <AddressText address={value} />;
            return (
                <a
                    href={href}
                    title={value}
                >
                    <span style={{ display: 'block', minWidth: 0 }}>
                        <AddressText address={value} />
                    </span>
                </a>
            );
        },
    };
}

export function sendDestinationCell(label = 'Destination') {
    const address = addressCell(label, 'destination');
    return {
        ...address,
        width: '11rem',
        render(row, index, context = {}) {
            const count = Number(row._send_recipient_count);
            if (!(count > 1)) return address.render(row, index, context);
            const coin = encodeURIComponent(context.coin ?? row.coin ?? '');
            const target = present(row.action_index)
                ? `/${coin}/action/${encodeURIComponent(row.action_index)}`
                : `/${coin}/tx/${encodeURIComponent(row.tx_hash)}`;
            return <a href={target}><Tag>{int(count)} recipients</Tag></a>;
        },
    };
}

export function contractCell(label, key) {
    return {
        label,
        key,
        width: '8rem',
        render(row, index, { coin } = {}) {
            const value = row[key];
            if (!present(value)) return DASH;
            if (present(coin) && isLinkField(key)) return linkedText(key, row, { coin }, int(value));
            return <a href={contractHref(value, coin ?? '')}>{int(value)}</a>;
        },
    };
}

// The action tells what the fields mean in a list whose rows do not name their action.
export function tokenCell(label, key, fallbackKey, action = null) {
    return {
        label,
        key,
        width: '11rem',
        render(row, index, context = {}) {
            const tick = row[key];
            if (!present(tick)) return valueOrDash(row[fallbackKey]);
            const known = present(context.coin) && isLinkField(key);
            const link = known ? fieldLink(key, tick, {
                coin: context.coin, records: action === null ? [row] : [row, { action }],
            }) : null;
            if (known && !link) return tick;
            return (
                <a href={link?.href ?? `/${encodeURIComponent(context.coin ?? '')}/token/${encodeURIComponent(tick)}`}>
                    <TokenIcon coin={link?.coin ?? context.coin} tick={tick} />
                    {tick}
                </a>
            );
        },
    };
}

export function amountCell(label, key) {
    return {
        label,
        key,
        width: '8rem',
        render: (row) => valueOrDash(row[key], amt),
    };
}

// Shows a dispenser's currency price in place of its coin amount, which is then stored as 0.
export function dispenserCostCell(cell) {
    return {
        ...cell,
        render: (row, index, context) => currencyPrice(row) ?? cell.render(row, index, context),
    };
}

export function numberCell(label, key) {
    return {
        label,
        key,
        width: '8rem',
        render: (row, index, context) => linkedText(key, row, context, valueOrDash(row[key], int)),
    };
}

export function textCell(label, key) {
    return {
        label,
        key,
        render: (row, index, context) => linkedText(key, row, context, valueOrDash(row[key])),
    };
}

export function viewCell() {
    return {
        label: 'View',
        key: 'view',
        align: 'right',
        width: '7rem',
        render(row, index, { coin } = {}) {
            if (present(row.action_index)) {
                return (
                    <a
                        className={partStyles.viewButton}
                        href={`/${coin}/action/${encodeURIComponent(row.action_index)}`}
                        aria-label={`View action ${row.action_index}`}
                    >
                        View
                    </a>
                );
            }
            if (present(row.tx_hash)) {
                return (
                    <a
                        className={partStyles.viewButton}
                        href={`/${coin}/tx/${encodeURIComponent(row.tx_hash)}`}
                        aria-label="View transaction"
                    >
                        View
                    </a>
                );
            }
            return null;
        },
    };
}

// Opens a dispenser's own page; a create that never opened keeps its transaction.
export function dispenserViewCell() {
    const view = viewCell();
    return {
        ...view,
        render(row, index, context = {}) {
            if (!present(row.action_index) || neverOpened(row)) {
                return view.render(row, index, context);
            }
            return (
                <a
                    className={partStyles.viewButton}
                    href={dispenserRowPath(context.coin, row)}
                    aria-label={`View dispenser ${row.action_index}`}
                >
                    View
                </a>
            );
        },
    };
}

export function listViewCell(list) {
    return list === 'dispensers' ? dispenserViewCell() : viewCell();
}

export function locksCell(label) {
    const key = 'locks';
    const lockIcons = [
        ['lock_max_supply', Coins, 'Max supply locked'],
        ['lock_mint', Printer, 'Mint locked'],
        ['lock_mint_supply', Landmark, 'Mint supply locked'],
        ['lock_max_mint', Gauge, 'Max mint locked'],
        ['lock_description', Info, 'Description locked'],
        ['lock_sleep', Bed, 'Sleep locked'],
        ['lock_callback', Recycle, 'Callback locked'],
    ];
    return {
        label,
        key,
        width: '9rem',
        render(row) {
            const locks = lockIcons.filter(([name]) => (
                row[name] === true || Number(row[name]) === 1
            ));
            if (locks.length === 0) return 'None';
            return (
                <span style={{ display: 'inline-flex', gap: '8px', color: 'var(--xc-text-muted)' }}>
                    {locks.map(([name, Icon, lockLabel]) => (
                        <Icon
                            key={name}
                            size={15}
                            title={lockLabel}
                            aria-label={lockLabel}
                        />
                    ))}
                </span>
            );
        },
    };
}
