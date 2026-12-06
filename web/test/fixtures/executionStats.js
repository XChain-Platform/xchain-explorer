// Copyright © 2025–2026 Dankest, LLC
// Based on XChain Platform by Dankest, LLC – https://dankest.llc
//
// SPDX-License-Identifier: AGPL-3.0-or-later
//
// This file is part of XChain Platform. Licensed under the GNU Affero
// General Public License v3.0 or later; see LICENSE.md. A commercial
// license (without AGPL source-disclosure terms) is available -
// contact legal@dankest.llc.

export const EXECUTION_STATS = {
    TBTC: {
        coin: 'TBTC',
        tip: { block: 4800000, time: 1796520000 },
        total: 103,
        recent: { h24: 4, d30: 44, newest_time: 1796517000 },
        by_status: {
            valid: 84,
            reverted: 9,
            invalid: 3,
            failed: 5,
            out_of_resource: 2,
            other: 0,
        },
        gas: {
            total: '2614605',
            largest: {
                gas_used: '158762',
                method: 'ask',
                contract_index: 128,
                contract_name: 'PriceOracle',
                action_index: 130,
            },
        },
        callers: 9,
        constructor_calls: 18,
        methods: [
            { method: 'ask', count: 19, last_index: 7031 },
            { method: 'handleResponse', count: 16, last_index: 7028 },
            { method: 'onPrice', count: 10, last_index: 6994 },
            { method: 'poke', count: 4, last_index: 6970 },
            { method: 'settle', count: 3, last_index: 6900 },
            { method: 'quote', count: 2, last_index: 6881 },
        ],
    },
    TLTC: {
        coin: 'TLTC',
        tip: { block: 5800000, time: 1796520000 },
        total: 7,
        recent: { h24: 1, d30: 7, newest_time: 1796518000 },
        by_status: {
            valid: 7,
            reverted: 0,
            invalid: 0,
            failed: 0,
            out_of_resource: 0,
            other: 0,
        },
        gas: {
            total: '7000',
            largest: {
                gas_used: '2000',
                method: 'mint',
                contract_index: 42,
                contract_name: 'TinyToken',
                action_index: 44,
            },
        },
        callers: 1,
        constructor_calls: 3,
        methods: [
            { method: 'mint', count: 4, last_index: 504 },
            { method: 'poke', count: 2, last_index: 502 },
            { method: 'burn', count: 1, last_index: 500 },
        ],
    },
    TDOGE: {
        coin: 'TDOGE',
        tip: { block: 68139589, time: 1796520000 },
        total: 75,
        recent: { h24: 0, d30: 6, newest_time: 1795641650 },
        by_status: {
            valid: 60,
            reverted: 6,
            invalid: 6,
            failed: 2,
            out_of_resource: 1,
            other: 0,
        },
        gas: {
            total: '3395744',
            largest: {
                gas_used: '1000000',
                method: 'spin',
                contract_index: 6441,
                contract_name: 'QAEdge',
                action_index: 6443,
            },
        },
        callers: 7,
        constructor_calls: 20,
        methods: [
            { method: 'poke', count: 6, last_index: 6519 },
            { method: 'enter', count: 6, last_index: 6516 },
            { method: 'checkin', count: 6, last_index: 6513 },
            { method: 'guard', count: 3, last_index: 6508 },
            { method: 'fail', count: 2, last_index: 6504 },
            { method: 'open', count: 2, last_index: 6502 },
            { method: 'stats', count: 2, last_index: 6500 },
            { method: 'redeem', count: 2, last_index: 6498 },
            { method: 'withdraw', count: 1, last_index: 6496 },
            { method: 'ping', count: 1, last_index: 6494 },
            { method: 'spin', count: 1, last_index: 6492 },
        ],
    },
};
