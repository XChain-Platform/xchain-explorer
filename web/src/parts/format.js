// Copyright © 2025–2026 Dankest, LLC
// Based on XChain Platform by Dankest, LLC – https://dankest.llc
//
// SPDX-License-Identifier: AGPL-3.0-or-later
//
// This file is part of XChain Platform. Licensed under the GNU Affero
// General Public License v3.0 or later; see LICENSE.md. A commercial
// license (without AGPL source-disclosure terms) is available -
// contact legal@dankest.llc.

import { getPreference } from '../shell/preferences.js';

const DASH = '–';

export const TIME_STYLES = Object.freeze(['relative', 'local', 'utc']);

const DECIMAL = /^([+-]?)(?:(\d+)(?:\.(\d*))?|\.(\d+))(?:e([+-]?\d+))?$/i;
const MAX_DECIMAL_EXPONENT = 10_000;

function decimalParts(value) {
    if (value == null || value === '') return null;
    const match = DECIMAL.exec(String(value).trim());
    if (!match) return null;
    const fraction = match[3] ?? match[4] ?? '';
    const exponent = Number(match[5] ?? 0);
    if (!Number.isSafeInteger(exponent) || Math.abs(exponent) > MAX_DECIMAL_EXPONENT) return null;

    let coefficient = BigInt(`${match[1]}${((match[2] ?? '') + fraction) || '0'}`);
    let scale = fraction.length - exponent;
    if (scale < 0) {
        coefficient *= 10n ** BigInt(-scale);
        scale = 0;
    }
    while (scale > 0 && coefficient % 10n === 0n) {
        coefficient /= 10n;
        scale -= 1;
    }
    return { coefficient, scale };
}

function decimalText({ coefficient, scale }) {
    const negative = coefficient < 0n;
    const digits = (negative ? -coefficient : coefficient).toString().padStart(scale + 1, '0');
    const unsigned = scale === 0
        ? digits
        : `${digits.slice(0, -scale)}.${digits.slice(-scale)}`;
    return negative ? `-${unsigned}` : unsigned;
}

function trimDecimal({ coefficient, scale }) {
    while (scale > 0 && coefficient % 10n === 0n) {
        coefficient /= 10n;
        scale -= 1;
    }
    return { coefficient, scale };
}

function decimalComparison(left, right) {
    const scale = Math.max(left.scale, right.scale);
    const a = left.coefficient * (10n ** BigInt(scale - left.scale));
    const b = right.coefficient * (10n ** BigInt(scale - right.scale));
    return a < b ? -1 : a > b ? 1 : 0;
}

function expandedDecimal(value) {
    const text = String(value);
    if (!/[eE]/.test(text)) return text;
    const parts = decimalParts(text);
    return parts === null ? text : decimalText(parts);
}

export function decimalIsPositive(value) {
    const parts = decimalParts(value);
    return parts !== null && parts.coefficient > 0n;
}

export function multiplyDecimal(left, right) {
    const a = decimalParts(left);
    const b = decimalParts(right);
    if (a === null || b === null) return null;
    return decimalText({ coefficient: a.coefficient * b.coefficient, scale: a.scale + b.scale });
}

export function addDecimal(left, right) {
    const a = decimalParts(left);
    const b = decimalParts(right);
    if (a === null || b === null) return null;
    const scale = Math.max(a.scale, b.scale);
    const coefficient = a.coefficient * (10n ** BigInt(scale - a.scale))
        + b.coefficient * (10n ** BigInt(scale - b.scale));
    return decimalText(trimDecimal({ coefficient, scale }));
}

export function compareDecimal(left, right) {
    const a = decimalParts(left);
    const b = decimalParts(right);
    return a === null || b === null ? null : decimalComparison(a, b);
}

export function shiftDecimal(value, places) {
    const parts = decimalParts(value);
    if (parts === null || !Number.isSafeInteger(places)) return null;
    let { coefficient, scale } = parts;
    scale -= places;
    if (scale < 0) {
        coefficient *= 10n ** BigInt(-scale);
        scale = 0;
    }
    return decimalText({ coefficient, scale });
}

export function percentage(amount, supply) {
    const a = decimalParts(amount);
    const s = decimalParts(supply);
    if (a === null || s === null || a.coefficient < 0n || s.coefficient <= 0n) return null;
    if (a.coefficient === 0n) return '0';

    const numerator = a.coefficient * (10n ** BigInt(s.scale));
    const denominator = s.coefficient * (10n ** BigInt(a.scale));
    if (numerator * 10_000n < denominator) return '<0.01';

    const scaled = numerator * 10_000n;
    let rounded = scaled / denominator;
    if ((scaled % denominator) * 2n >= denominator) rounded += 1n;
    return decimalText(trimDecimal({ coefficient: rounded, scale: 2 }));
}

export function formatPercentage(value) {
    const parts = decimalParts(value);
    if (parts === null || parts.coefficient < 0n) return null;
    if (parts.coefficient === 0n) return '0.00';
    if (decimalComparison(parts, { coefficient: 1n, scale: 2 }) < 0) return '<0.01';

    let coefficient = parts.coefficient;
    if (parts.scale < 2) {
        coefficient *= 10n ** BigInt(2 - parts.scale);
    } else if (parts.scale > 2) {
        const divisor = 10n ** BigInt(parts.scale - 2);
        const quotient = coefficient / divisor;
        coefficient = (coefficient % divisor) * 2n >= divisor ? quotient + 1n : quotient;
    }
    return decimalText({ coefficient, scale: 2 });
}

export function amt(v, maxFrac = 8) {
    if (v == null || v === '') return DASH;
    const [integer, fraction = ''] = expandedDecimal(v).split('.');
    const trimmedFraction = fraction.slice(0, maxFrac).replace(/0+$/, '');
    const groupedInteger = integer.replace(/\B(?=(\d{3})+(?!\d))/g, ',');
    return trimmedFraction ? `${groupedInteger}.${trimmedFraction}` : groupedInteger;
}

export function int(v) {
    if (v == null) return DASH;
    return String(v).replace(/\B(?=(\d{3})+(?!\d))/g, ',');
}

function relativeTime(ts, now) {
    const seconds = now - Number(ts);
    if (seconds < 60) return 'just now';
    if (seconds < 90) return `${seconds}s ago`;
    if (seconds < 5400) return `${Math.round(seconds / 60)} min ago`;
    if (seconds < 129600) return `${Math.round(seconds / 3600)} h ago`;
    return `${Math.round(seconds / 86400)} days ago`;
}

function finiteTimestamp(ts) {
    if (!ts) return null;
    const value = Number(ts);
    return Number.isFinite(value) ? value : null;
}

export function ago(ts, now = Math.floor(Date.now() / 1000)) {
    const value = finiteTimestamp(ts);
    if (value === null) return DASH;
    return formatTime(value, getPreference('time'), now);
}

export function date(ts) {
    const value = finiteTimestamp(ts);
    if (value === null) return DASH;
    return new Date(value * 1000).toISOString().slice(0, 16).replace('T', ' ') + ' UTC';
}

export function formatTime(ts, style, now = Math.floor(Date.now() / 1000)) {
    const timestamp = finiteTimestamp(ts);
    if (timestamp === null) return DASH;
    if (style === 'local') {
        const value = new Date(timestamp * 1000);
        const pad = (part) => String(part).padStart(2, '0');
        return `${value.getFullYear()}-${pad(value.getMonth() + 1)}-${pad(value.getDate())} `
            + `${pad(value.getHours())}:${pad(value.getMinutes())}`;
    }
    if (style === 'utc') return date(timestamp);
    return relativeTime(timestamp, now);
}

export function short(v, head = 6, tail = 4) {
    const value = String(v == null ? '' : v);
    return value.length <= head + tail + 1
        ? value
        : `${value.slice(0, head)}…${value.slice(-tail)}`;
}
