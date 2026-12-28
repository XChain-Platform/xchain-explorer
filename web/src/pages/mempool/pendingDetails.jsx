// Copyright © 2025-2026 Dankest, LLC
// SPDX-License-Identifier: AGPL-3.0-or-later

import { useState } from 'react';
import { ActionDetails } from '../../actions/ActionDetails.jsx';
import { actionDetails } from '../../actions/details/index.js';
import { FittedDetails } from '../../lists/cells.jsx';
import styles from './pendingDetails.module.css';

const AMOUNT = /^\d+(?:\.\d+)?$/;

function present(value) {
    return value !== null && value !== undefined && value !== '';
}

function validLeg(leg) {
    return leg
        && present(leg.address)
        && present(leg.tick)
        && AMOUNT.test(String(leg.amount ?? ''));
}

function sumAmounts(legs) {
    const scale = legs.reduce((largest, leg) => (
        Math.max(largest, String(leg.amount).split('.')[1]?.length ?? 0)
    ), 0);
    const total = legs.reduce((sum, leg) => {
        const amount = String(leg.amount);
        const legScale = amount.split('.')[1]?.length ?? 0;
        return sum + BigInt(amount.replace('.', '')) * (10n ** BigInt(scale - legScale));
    }, 0n);
    if (scale === 0) return total.toString();
    const digits = total.toString().padStart(scale + 1, '0');
    return `${digits.slice(0, -scale)}.${digits.slice(-scale)}`.replace(/\.?0+$/, '');
}

function rawSendLegs(data) {
    if (!present(data)) return null;
    const parts = String(data).split('|');
    if (String(parts[0]).toUpperCase() !== 'SEND') return null;
    if (parts[1] === '0') {
        if (parts.length < 5 || parts.length > 6) return null;
        return [{ tick: parts[2], amount: parts[3], address: parts[4] }];
    }
    if (parts[1] !== '1' || parts.length < 5) return null;
    const fields = parts.slice(3);
    const legFields = fields.length % 2 === 0 ? fields : fields.slice(0, -1);
    if (legFields.length < 2) return null;
    const legs = [];
    for (let index = 0; index < legFields.length; index += 2) {
        legs.push({ tick: parts[2], amount: legFields[index], address: legFields[index + 1] });
    }
    return legs;
}

function safeSendLegs(row) {
    const credits = row?.pending?.credits;
    if (Array.isArray(credits) && credits.length > 0) {
        return credits.every(validLeg) ? credits : null;
    }
    const parsed = rawSendLegs(row?.data);
    return parsed?.every(validLeg) ? parsed : null;
}

export function pendingActionDetails(row, coin) {
    if (String(row?.action ?? '').toUpperCase() !== 'SEND') return null;
    const summaryCount = Number(row?.recipient_count);
    if (Number.isSafeInteger(summaryCount) && summaryCount > 0
        && present(row?.recipient_total) && present(row?.recipient_tick)) {
        if (summaryCount === 1 && present(row?.recipient_address)) {
            return [
                { address: String(row.recipient_address), coin },
                { text: ' · ' },
                { amount: String(row.recipient_total), tick: String(row.recipient_tick) },
            ];
        }
        return [
            { text: `${summaryCount.toLocaleString('en-US')} recipients · ` },
            { amount: String(row.recipient_total), tick: String(row.recipient_tick) },
        ];
    }
    const legs = safeSendLegs(row);
    if (!legs?.length) return null;
    const tick = String(legs[0].tick);
    if (!legs.every((leg) => String(leg.tick) === tick)) return null;
    if (legs.length === 1) {
        return [
            { address: String(legs[0].address), coin },
            { text: ' · ' },
            { amount: String(legs[0].amount), tick },
        ];
    }
    return [
        { text: `${legs.length.toLocaleString('en-US')} recipients · ` },
        { amount: sumAmounts(legs), tick },
    ];
}

// Names a waiting send's legs the way an indexed send carries them.
function sendFields(row) {
    const legs = safeSendLegs(row) ?? [];
    const count = Number(row.recipient_count) || Number(row.pending_counts?.credits) || legs.length;
    const totals = row.pending_totals?.credits ?? [];
    const ticks = new Set((totals.length > 0 ? totals : legs).map(({ tick }) => String(tick)));
    if (count === 1) {
        const destination = row.recipient_address ?? legs[0]?.address;
        if (!present(destination)) return null;
        return {
            destination,
            amount: row.recipient_total ?? legs[0]?.amount,
            tick: row.recipient_tick ?? legs[0]?.tick,
        };
    }
    if (!(count > 1)) return null;
    if (ticks.size > 1) return { leg_count: count, mixed_tokens: true };
    const complete = legs.length === count ? sumAmounts(legs) : null;
    return {
        leg_count: count,
        leg_total: row.recipient_total ?? totals[0]?.amount ?? complete,
        mixed_tokens: false,
        tick: row.recipient_tick ?? totals[0]?.tick ?? legs[0]?.tick,
    };
}

// Words a waiting send in a list row with the same function that words an indexed one.
export function pendingRowSegments(row, coin) {
    if (String(row?.action ?? '').toUpperCase() !== 'SEND') return null;
    const fields = sendFields(row);
    return fields && actionDetails('SEND', fields, coin);
}

export function PendingDetails({ coin, row, segments = null, fitted = false }) {
    const described = segments
        ?? (fitted ? pendingRowSegments(row, coin) : pendingActionDetails(row, coin));
    const bubble = fitted && described?.some((segment) => Object.hasOwn(segment, 'badge'));
    if (!described) {
        return <span className={styles.listLine} title={String(row?.data ?? '')}>{String(row?.data ?? '')}</span>;
    }
    return (
        <span className={fitted
            ? [styles.listLine, bubble && styles.bubbleLine].filter(Boolean).join(' ')
            : styles.fullDetails}>
            {fitted
                ? <FittedDetails coin={coin} segments={described} />
                : <ActionDetails coin={coin} segments={described} />}
        </span>
    );
}

// Keeps a header's action summary on one line, with the full sentence on hover.
export function PendingSummary({ coin, segments }) {
    return (
        <span className={styles.listLine}>
            <ActionDetails coin={coin} segments={segments} />
        </span>
    );
}

export function pendingDetailsCell(label = 'Details') {
    return {
        label,
        key: 'details',
        width: '14rem',
        className: styles.sentColumn,
        render: (row, index, { coin } = {}) => <PendingDetails coin={coin} row={row} fitted />,
    };
}

// Shows the action text as one plain line; a click opens the full text and another closes it.
export function PendingPayload({ value, length = null, load = null }) {
    const [open, setOpen] = useState(false);
    const [full, setFull] = useState(null);
    const [loading, setLoading] = useState(false);
    const text = String(full ?? value ?? '');
    const truncated = full === null && typeof load === 'function'
        && Number(length) > String(value ?? '').length;
    const toggle = (event) => {
        // Ignores a press on the scroll bar of the opened text.
        const box = event.currentTarget;
        if(open && event.clientX - box.getBoundingClientRect().left > box.clientWidth) return;
        // Keeps the text open while the reader is selecting part of it.
        if(open && String(window.getSelection?.() ?? '') !== '') return;
        setOpen(!open);
        if(open || loading || !truncated) return;
        setLoading(true);
        Promise.resolve(load()).then(
            result => { setFull(result); setLoading(false); },
            () => setLoading(false),
        );
    };
    // Scrolls the opened text from the keyboard, which not every browser does for a button.
    const scroll = (event) => {
        const box = event.currentTarget;
        const step = { ArrowDown: 40, ArrowUp: -40, PageDown: box.clientHeight, PageUp: -box.clientHeight }[event.key];
        if(!open || !step) return;
        event.preventDefault();
        box.scrollTop += step;
    };
    return (
        <div className={styles.payload}>
            <button className={styles.payloadToggle} type="button" aria-expanded={open}
                onClick={toggle} onKeyDown={scroll} title={open ? 'Close the full text' : 'Show the full text'}>
                {open
                    ? <span className={styles.payloadFull} data-testid="pending-payload">{text}</span>
                    : <span className={styles.payloadLine}>{String(value ?? '').slice(0, 512)}</span>}
            </button>
            {open && loading ? <p role="status">Loading the full text...</p> : null}
        </div>
    );
}
