// Copyright © 2025–2026 Dankest, LLC
// Based on XChain Platform by Dankest, LLC – https://dankest.llc
//
// SPDX-License-Identifier: AGPL-3.0-or-later
//
// This file is part of XChain Platform. Licensed under the GNU Affero
// General Public License v3.0 or later; see LICENSE.md. A commercial
// license (without AGPL source-disclosure terms) is available -
// contact legal@dankest.llc.

const STATE_RANK = Object.freeze({
    missing: 0,
    unknown: 0,
    unconfirmed: 1,
    confirmed_indexing: 2,
    indexed: 3,
});

function stateName(current) {
    if (typeof current === 'string') return current;
    return current?.state ?? 'unknown';
}

function matchingHash(frame, watchedHash) {
    if (!watchedHash) return true;
    const frameHash = frame?.data?.tx_hash;
    return typeof frameHash === 'string'
        && frameHash.toLowerCase() === String(watchedHash).toLowerCase();
}

function advance(current, candidate) {
    const currentRank = STATE_RANK[current] ?? 0;
    return currentRank > STATE_RANK[candidate] ? current : candidate;
}

export function reduceTxLifecycle(current, frame, watchedHash = null) {
    const state = stateName(current);
    if (!frame || frame.type === 'NEW_BLOCK') return { state, reread: false };
    if (!matchingHash(frame, watchedHash)) return { state, reread: false };

    if (frame.type === 'MEMPOOL_ACTION') {
        return { state: advance(state, 'unconfirmed'), reread: false };
    }
    if (frame.type === 'MEMPOOL_REMOVED') {
        return { state, reread: true };
    }
    if (frame.type === 'TX_CONFIRMED') {
        return { state: advance(state, 'confirmed_indexing'), reread: true };
    }
    if (frame.type === 'TX_INDEXED') {
        return { state: 'indexed', reread: true };
    }
    return { state, reread: false };
}
