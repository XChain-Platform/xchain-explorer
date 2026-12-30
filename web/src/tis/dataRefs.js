/*********************************************************************
 *
 * Copyright © 2025–2026 Dankest, LLC
 * Based on XChain Platform by Dankest, LLC – https://dankest.llc
 *
 * SPDX-License-Identifier: AGPL-3.0-or-later
 *
 * This file is part of XChain Platform. Licensed under the GNU Affero
 * General Public License v3.0 or later; see LICENSE.md. A commercial
 * license (without AGPL source-disclosure terms) is available -
 * contact legal@dankest.llc.
 *
 **********************************************************************/

const CHAINS = ['BTC', 'LTC', 'DOGE'];
const NETWORK_PREFIXES = ['', 'T', 'R'];
const ACTION_REF = /^action:(?:(BTC|LTC|DOGE):)?([0-9]+)$/i;

function parseCoin(value) {
    if (value === null || value === undefined) return null;
    const upper = String(value).toUpperCase();
    for (const chain of CHAINS) {
        for (const prefix of NETWORK_PREFIXES) {
            if (upper === prefix + chain) return { chain, prefix };
        }
    }
    return null;
}

export function actionRefTarget(ref, pageCoin) {
    if (typeof ref !== 'string') return null;
    const match = ref.trim().match(ACTION_REF);
    if (!match) return null;

    const effectivePageCoin = pageCoin || null;
    const coinInput = match[1] || pageCoin;
    const page = parseCoin(effectivePageCoin);
    const named = parseCoin(coinInput);
    const coin = page
        ? page.prefix + (named ? named.chain : page.chain)
        : (named ? named.prefix + named.chain : (effectivePageCoin || coinInput));
    return { coin, index: match[2] };
}

export function resolveTisDataRefs(tis, { pageCoin, rawPath } = {}) {
    const resolved = { ...tis };
    for (const key of ['images', 'audio', 'video', 'files']) {
        if (!Array.isArray(tis[key]) || tis[key].length === 0) continue;
        resolved[key] = tis[key].map((entry) => {
            if (!entry) return entry;
            const item = { ...entry };
            const target = actionRefTarget(item.data_ref, pageCoin);
            if (target && typeof rawPath === 'function') {
                item.data = rawPath(target.coin, target.index);
            }
            if (item.data === null || item.data === undefined || item.data === '') {
                item.data = '';
            }
            return item;
        });
    }
    return resolved;
}

export function rawFilePathRule(rawPath, coins) {
    if (typeof rawPath !== 'function' || !Array.isArray(coins)) return () => false;

    const marker = 'FILEINDEX';
    const patterns = [];
    try {
        for (const coin of coins) {
            const value = rawPath(coin, marker);
            if (typeof value !== 'string') return () => false;
            const first = value.indexOf(marker);
            if (first < 0 || first !== value.lastIndexOf(marker)) return () => false;
            patterns.push([value.slice(0, first), value.slice(first + marker.length)]);
        }
    } catch {
        return () => false;
    }

    return (value) => {
        if (typeof value !== 'string') return false;
        return patterns.some(([before, after]) => {
            if (!value.startsWith(before) || !value.endsWith(after)) return false;
            const end = value.length - after.length;
            if (end < before.length) return false;
            return /^[0-9]+$/.test(value.slice(before.length, end));
        });
    };
}
