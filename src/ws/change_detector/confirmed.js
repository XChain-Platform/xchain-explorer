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
 **********************************************************************
 *
 * XChain Explorer - Change Detector, confirmed-pending diff
 *
 * Turns the decoder transactions above the indexer's tip into one
 * `confirmed_pending` transition and one later `confirmed_indexed`
 * transition per transaction.
 *
 ********************************************************************/

'use strict';

const { chainIndex } = require('../../lib/chain_index.js');

const CONFIRMED_INDEXED_MAX_READS = 4;

class ConfirmedDiff {

    // Diff one bulk confirmed-pending read against the last successful poll.
    // A null read preserves the last snapshot because it proves no transition.
    async checkConfirmedForCoin(coin) {
        if (!this.db || typeof this.db.getDecoderConfirmedPending !== 'function') return;
        const state = this.confirmedState[coin];
        if (!state) return;

        const result = await this.db.getDecoderConfirmedPending({ coin });
        if (result === null) return;

        const current = indexRows(result && result.rows, result && result.last_block);
        if (!state.initialized) {
            state.seenHashes = current;
            state.indexedCursor = wholeBlockCursor(result && result.last_block);
            state.indexedRollbackSeq = rollbackSequence(this, coin);
            state.initialized = true;
            return;
        }

        // Final transitions come from rows the indexer tip has actually covered,
        // not from absence in the capped pending window. The cursor is constant
        // memory and each tick performs at most a fixed number of page reads.
        rewindIndexedCursor(this, coin, state, result && result.last_block);
        await drainIndexed(this, coin, state, result && result.last_block);

        const added = [];
        for (const [hash, row] of current) {
            if (!state.seenHashes.has(hash)) added.push(row);
        }

        const indexer = added.length ? await indexerMetadata(this.db, coin, result) : null;
        for (const row of added)
            this.emit('confirmed_pending', coin, Object.assign({}, row, { indexer }));

        state.seenHashes = current;
    }
}

function rewindIndexedCursor(detector, coin, state, throughBlock) {
    const through = chainIndex(throughBlock);
    if (!state.indexedCursor || through === null) return;
    let rewind = isAbove(state.indexedCursor.block, through) ? through : null;
    const coinState = detector.state && detector.state[coin];
    const handled = Number(state.indexedRollbackSeq) || 0;
    const latest = Number(coinState && coinState.rollbackSeq) || 0;
    for (const rollback of coinState && coinState.rollbacks || []) {
        if (!rollback || Number(rollback.seq) <= handled) continue;
        try {
            const beforeFork = (BigInt(rollback.forkBlock) - 1n).toString();
            if (isAbove(state.indexedCursor.block, beforeFork) &&
                (rewind === null || isAbove(rewind, beforeFork))) rewind = beforeFork;
        } catch (e) {
            // A malformed rollback record cannot safely move a valid cursor.
        }
    }
    state.indexedRollbackSeq = latest;
    if (rewind !== null) state.indexedCursor = wholeBlockCursor(rewind);
}

function rollbackSequence(detector, coin) {
    return Number(detector.state && detector.state[coin] &&
        detector.state[coin].rollbackSeq) || 0;
}

async function drainIndexed(detector, coin, state, throughBlock) {
    if (typeof detector.db.getDecoderConfirmedIndexed !== 'function') return;
    const through = chainIndex(throughBlock);
    if (!state.indexedCursor || through === null ||
        !cursorBeforeBlock(state.indexedCursor, through)) return;

    for (let read = 0; read < CONFIRMED_INDEXED_MAX_READS; read++) {
        const page = await detector.db.getDecoderConfirmedIndexed(
            { coin }, state.indexedCursor, through
        );
        if (page === null) return;
        const rows = Array.isArray(page && page.rows) ? page.rows : [];
        let advanced = false;
        for (const row of rows) {
            const next = rowCursor(row);
            if (!next || !cursorAfter(next, state.indexedCursor) || isAbove(next.block, through))
                return;
            detector.emit('confirmed_indexed', coin, row);
            state.indexedCursor = next;
            advanced = true;
        }
        if (page && page.complete === true) {
            state.indexedCursor = wholeBlockCursor(through);
            return;
        }
        if (!advanced) return;
    }
}

function wholeBlockCursor(block) {
    const value = chainIndex(block);
    return value === null ? null : { block: value, tx: null };
}

function rowCursor(row) {
    const block = chainIndex(row && row.block_index);
    const tx = chainIndex(row && row.tx_index);
    return block === null || tx === null ? null : { block, tx };
}

function cursorAfter(next, previous) {
    try {
        const nextBlock = BigInt(next.block), previousBlock = BigInt(previous.block);
        return nextBlock > previousBlock ||
            (nextBlock === previousBlock && previous.tx !== null && BigInt(next.tx) > BigInt(previous.tx));
    } catch (e) { return false; }
}

function cursorBeforeBlock(cursor, block) {
    try {
        const cursorBlock = BigInt(cursor.block), ceiling = BigInt(block);
        return cursorBlock < ceiling || (cursorBlock === ceiling && cursor.tx !== null);
    } catch (e) { return false; }
}

function isAbove(left, right) {
    try { return BigInt(left) > BigInt(right); }
    catch (e) { return false; }
}

// Index one bounded reader result without any per-row reads.
function indexRows(rows, lastBlock) {
    const indexed = new Map();
    for (const row of Array.isArray(rows) ? rows : []) {
        if (!row || row.tx_hash === null || row.tx_hash === undefined) continue;
        // The reader contract already returns only rows above the tip. Keep the
        // state machine safe if a stale cache ever overlaps the advancing tip.
        if (atOrBelow(row.block_index, lastBlock)) continue;
        indexed.set(String(row.tx_hash).toLowerCase(), row);
    }
    return indexed;
}

function atOrBelow(blockIndex, lastBlock) {
    if (blockIndex === null || blockIndex === undefined ||
        lastBlock === null || lastBlock === undefined) return false;
    try { return BigInt(blockIndex) <= BigInt(lastBlock); }
    catch (e) { return false; }
}

// Reuse the cached status reader for the two indexer-health fields the pending
// reader does not return. The result's last_block remains the transition's tip.
async function indexerMetadata(db, coin, result) {
    const indexer = {
        last_block: chainIndex(result.last_block),
        state: null,
        wait_clears_at: null
    };
    if (typeof db.getStatus !== 'function') return indexer;
    try {
        const rows = await db.getStatus({ coin });
        const status = Array.isArray(rows) ? rows[0] : null;
        if (status) {
            indexer.state = status.indexer_state && status.indexer_state[coin] !== undefined
                ? status.indexer_state[coin] : null;
            indexer.wait_clears_at = status.indexer_wait_clears_at &&
                status.indexer_wait_clears_at[coin] !== undefined
                ? status.indexer_wait_clears_at[coin] : null;
        }
    } catch (e) {
        // Keep the position and publish unknown health when status is unavailable.
    }
    return indexer;
}

module.exports = ConfirmedDiff.prototype;
