/*********************************************************************
 *
 * Copyright © 2025-2026 Dankest, LLC
 * Based on XChain Platform by Dankest, LLC - https://dankest.llc
 *
 * SPDX-License-Identifier: AGPL-3.0-or-later
 *
 * This file is part of XChain Platform. Licensed under the GNU Affero
 * General Public License v3.0 or later; see LICENSE.md. A commercial
 * license (without AGPL source-disclosure terms) is available -
 * contact legal@dankest.llc.
 *
 ********************************************************************/

export function parseUsd(text) {
    const match = String(text).match(/\$(\d{1,3}(?:,\d{3})+|\d+)(?:\.(\d+))?/);
    if (!match) return null;
    return Number(`${match[1].replaceAll(',', '')}${match[2] === undefined ? '' : `.${match[2]}`}`);
}

export function dollarWithin(text, amount, priceUsd, tolerance = 0.02) {
    const shown = parseUsd(text);
    const expected = Number(amount) * Number(priceUsd);
    const ok = typeof shown === 'number'
        && (expected > 0
            ? Math.abs(shown - expected) <= tolerance * expected
            : expected === 0 && shown === 0);
    return { ok, shown, expected };
}

export function normalizeColor(value) {
    const normalized = String(value).trim().toLowerCase();
    const hex = normalized.match(/^#([0-9a-f]{3}|[0-9a-f]{6})$/);
    if (hex) {
        const digits = hex[1].length === 3
            ? [...hex[1]].map((digit) => digit.repeat(2)).join('')
            : hex[1];
        return `#${digits}`;
    }

    const rgb = normalized.match(/^rgb\(\s*(\d+)\s*,\s*(\d+)\s*,\s*(\d+)\s*\)$/);
    if (!rgb) return null;
    const channels = rgb.slice(1).map(Number);
    if (channels.some((channel) => channel > 255)) return null;
    return `#${channels.map((channel) => channel.toString(16).padStart(2, '0')).join('')}`;
}
