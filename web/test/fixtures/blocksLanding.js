// Copyright © 2025–2026 Dankest, LLC
// Based on XChain Platform by Dankest, LLC – https://dankest.llc
//
// SPDX-License-Identifier: AGPL-3.0-or-later
//
// This file is part of XChain Platform. Licensed under the GNU Affero
// General Public License v3.0 or later; see LICENSE.md. A commercial
// license (without AGPL source-disclosure terms) is available -
// contact legal@dankest.llc.

const DEFAULTS = Object.freeze({
    TBTC: Object.freeze({ tip: 165028, total: 15329 }),
    TLTC: Object.freeze({ tip: 5109345, total: 246846 }),
    TDOGE: Object.freeze({ tip: 68139685, total: 292186 }),
});

function defaultsFor(coin) {
    const defaults = DEFAULTS[coin];
    if (!defaults) throw new RangeError(`Unsupported testnet coin: ${coin}`);
    return defaults;
}

function actionCounts(actions, index) {
    if (typeof actions === 'function') return actions(index);
    if (Array.isArray(actions)) return actions[index] ?? {};
    if (actions && typeof actions === 'object') return actions;
    if (typeof actions === 'number') return { actions };
    return { sends: index + 1 };
}

export function blockListBody(coin, {
    rows = 7,
    total = defaultsFor(coin).total,
    tip = defaultsFor(coin).tip,
    tipTime = 1764900000,
    gaps = 588,
    actions,
} = {}) {
    const data = [];
    let timestamp = tipTime;
    for (let index = 0; index < rows; index += 1) {
        if (index > 0) {
            timestamp -= Array.isArray(gaps) ? (gaps[index - 1] ?? 588) : gaps;
        }
        data.push({
            block_index: tip - index,
            timestamp,
            actions: actionCounts(actions, index),
        });
    }
    return { total, data };
}

export function blockStatsBody(coin, { avg = 588 } = {}) {
    const { tip } = defaultsFor(coin);
    return {
        coin,
        tip: { block: tip, time: 1764900000 },
        window: {
            blocks: 100,
            from_block: tip - 100,
            to_block: tip,
            from_time: 1764841200,
            to_time: 1764900000,
        },
        avg_block_seconds: avg,
    };
}

export function statusBody(perCoin) {
    const entries = Object.entries(perCoin);
    return {
        indexer_state: Object.fromEntries(entries.map(([coin, value]) => [
            coin,
            value.state ?? null,
        ])),
        decoder_lag_blocks: Object.fromEntries(entries.map(([coin, value]) => [
            coin,
            value.decoderLag ?? null,
        ])),
        chain_lag_blocks: Object.fromEntries(entries.map(([coin, value]) => [
            coin,
            value.chainLag ?? null,
        ])),
        replica_halted: Object.fromEntries(entries.map(([coin, value]) => [
            coin,
            value.halted ?? null,
        ])),
    };
}
