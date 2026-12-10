// Copyright © 2025–2026 Dankest, LLC
// Based on XChain Platform by Dankest, LLC – https://dankest.llc
//
// SPDX-License-Identifier: AGPL-3.0-or-later
//
// This file is part of XChain Platform. Licensed under the GNU Affero
// General Public License v3.0 or later; see LICENSE.md. A commercial
// license (without AGPL source-disclosure terms) is available -
// contact legal@dankest.llc.

export const stakingSummary = Object.freeze({
    tip: 165028,
    counting: [],
    stake_rows: {
        rows: 19,
        valid_rows: 18,
        invalid_rows: 1,
        invalid_by_status: { 'invalid: insufficient funds (STAKE)': 1 },
    },
    valid: {
        rows: 18,
        active_rows: 12,
        pending_rows: 0,
        deactivated_rows: 6,
        signing_keys: 9,
        active_signing_keys: 7,
        stakers: 13,
        active_stake: '250110.00000000',
        valid_stake: '400110.00000000',
        new_stake_rows: 13,
        top_up_rows: 5,
        latest_deactivation_block: 155418,
        newest_stake: { block_index: 156290, timestamp: 1791763200 },
        newest_join: { block_index: 156284, timestamp: 1791763200 },
        last_24h: 0,
        last_7d: 1,
    },
    hub_status: {
        rows: { active: 11, peered: 2, unregistered: 5, other: 0 },
        active_rows: { active: 10, peered: 0, unregistered: 2, other: 0 },
    },
    capabilities: {
        keys: 9,
        rows: 45,
        qualified_rows: 30,
        keys_all_qualified: 6,
        keys_none_qualified: 3,
        by_capability: [
            { capability: 'full_node', keys: 9, qualified_keys: 6 },
            { capability: 'attestation', keys: 9, qualified_keys: 6 },
            { capability: 'oracle_publish', keys: 9, qualified_keys: 6 },
            { capability: 'cross_chain', keys: 9, qualified_keys: 6 },
            { capability: 'price', keys: 9, qualified_keys: 6 },
        ],
    },
    attestations: {
        validators: 7,
        fulfilled: 33,
        missed: 45,
        slashed: 0,
        last_updated_block: 152108,
        quality_min: '0.0000',
        quality_max: '0.0000',
    },
});
