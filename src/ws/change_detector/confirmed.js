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
            state.initialized = true;
            return;
        }

        // Announce remembered rows only when the indexer tip has reached their
        // block. A row absent above the tip was rolled back and leaves silently.
        for (const row of state.seenHashes.values()) {
            if (atOrBelow(row.block_index, result.last_block))
                this.emit('confirmed_indexed', coin, row);
        }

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
        last_block: result.last_block === undefined ? null : result.last_block,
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
