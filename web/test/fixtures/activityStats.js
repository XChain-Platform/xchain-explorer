// Copyright © 2025–2026 Dankest, LLC
// Based on XChain Platform by Dankest, LLC – https://dankest.llc
//
// SPDX-License-Identifier: AGPL-3.0-or-later
//
// This file is part of XChain Platform. Licensed under the GNU Affero
// General Public License v3.0 or later; see LICENSE.md. A commercial
// license (without AGPL source-disclosure terms) is available -
// contact legal@dankest.llc.

const DAY_SECONDS = 24 * 60 * 60;

function daysEnding(t, counts) {
    return counts.map((count, index) => ({
        t: t - ((counts.length - 1 - index) * DAY_SECONDS),
        count,
    }));
}

function totals(scale) {
    return {
        sends: 600 * scale,
        prices: 400 * scale,
        anchor_actions: 300 * scale,
        mints: 250 * scale,
        issues: 220 * scale,
        dispenses: 190 * scale,
        orders: 180 * scale,
        order_matches: 170 * scale,
        lists: 160 * scale,
        dispensers: 150 * scale,
        batches: 140 * scale,
        swaps: 130 * scale,
        files: 120 * scale,
        tokens: 20 * scale,
        full_node_verifications: 10 * scale,
        zero_rows: 0,
    };
}

const DECEMBER_4_2026 = 1796342400;
const DECEMBER_3_2026 = DECEMBER_4_2026 - DAY_SECONDS;

export const activityStats = Object.freeze({
    TBTC: {
        stats: {
            coin: 'TBTC',
            tip: { block: 156401, time: 1796425200 },
            window: { days: 30, from_time: 1793836800, to_time: 1796425200 },
            recent: {
                h24: { actions: 7, senders: 2 },
                d7: { actions: 45 },
                d30: { actions: 190 },
            },
            by_type: [
                { action: 'SEND', count: 90 },
                { action: 'DISPENSE', count: 35 },
                { action: 'ORDER', count: 20 },
                { action: 'ISSUE', count: 15 },
                { action: 'MINT', count: 10 },
                { action: 'PRICE', count: 8 },
                { action: 'SWAP', count: 6 },
                { action: 'OPEN_DISPENSER', count: 4 },
                { action: 'BROADCAST', count: 2 },
            ],
            days: daysEnding(DECEMBER_4_2026, [...Array(29).fill(6), 16]),
        },
        network: {
            network: { block: 156401, time: 1796425200, unconfirmed: 3, unconfirmed_node: 4 },
            totals: totals(1),
        },
        actions: {
            data: [{
                action: 'SEND',
                action_index: '156401:2',
                block_index: 156401,
                source: 'tb1qactionsfixture',
                timestamp: 1796425200,
                tx_hash: 'aa'.repeat(32),
                tx_index: 2,
            }],
            total: 593,
        },
    },
    TLTC: {
        stats: {
            coin: 'TLTC',
            tip: { block: 284712, time: 1796338800 },
            window: { days: 30, from_time: 1793750400, to_time: 1796338800 },
            recent: {
                h24: { actions: 1, senders: 1 },
                d7: { actions: 18 },
                d30: { actions: 80 },
            },
            by_type: [
                { action: 'SEND', count: 30 },
                { action: 'DISPENSE', count: 12 },
                { action: 'ORDER', count: 8 },
                { action: 'ISSUE', count: 7 },
                { action: 'MINT', count: 6 },
                { action: 'PRICE', count: 5 },
                { action: 'SWAP', count: 4 },
                { action: 'OPEN_DISPENSER', count: 3 },
                { action: 'BROADCAST', count: 3 },
                { action: 'BET', count: 2 },
            ],
            days: daysEnding(DECEMBER_3_2026, [...Array(29).fill(2), 22]),
        },
        network: {
            network: { block: 284712, time: 1796338800, unconfirmed: null, unconfirmed_node: null },
            totals: totals(2),
        },
        actions: {
            data: [{
                action: 'ISSUE',
                action_index: '284712:1',
                block_index: 284712,
                source: 'tltc1qactionsfixture',
                timestamp: 1796338800,
                tx_hash: 'bb'.repeat(32),
                tx_index: 1,
            }],
            total: 82,
        },
    },
    TDOGE: {
        stats: {
            coin: 'TDOGE',
            tip: { block: 6078123, time: 1796428800 },
            window: { days: 30, from_time: 1793836800, to_time: 1796428800 },
            recent: {
                h24: { actions: 33, senders: 3 },
                d7: { actions: 170 },
                d30: { actions: 747 },
            },
            by_type: [
                { action: 'SEND', count: 400 },
                { action: 'DISPENSE', count: 110 },
                { action: 'ORDER', count: 60 },
                { action: 'ISSUE', count: 50 },
                { action: 'MINT', count: 40 },
                { action: 'PRICE', count: 30 },
                { action: 'SWAP', count: 20 },
                { action: 'OPEN_DISPENSER', count: 15 },
                { action: 'BROADCAST', count: 10 },
                { action: 'BET', count: 7 },
                { action: 'DIVIDEND', count: 5 },
            ],
            days: daysEnding(DECEMBER_4_2026, [...Array(29).fill(24), 51]),
        },
        network: {
            network: { block: 6078123, time: 1796428800, unconfirmed: 7, unconfirmed_node: 8 },
            totals: totals(3),
        },
        actions: {
            data: [{
                action: 'PRICE',
                action_index: '6078123:7',
                block_index: 6078123,
                source: 'tdoge1qactionsfixture',
                timestamp: 1796428800,
                tx_hash: 'cc'.repeat(32),
                tx_index: 7,
            }],
            total: 7024,
        },
    },
});
