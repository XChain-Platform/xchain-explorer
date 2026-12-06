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

export function amt(v, maxFrac = 8) {
    if (v == null || v === '') return DASH;
    const [integer, fraction = ''] = String(v).split('.');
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
