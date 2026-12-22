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
 * XChain Explorer - Broadcaster, confirmed transaction frames
 *
 * TX_CONFIRMED and TX_INDEXED share the mempool serial queue, destination
 * matcher and address-recipient projection so all transaction state frames
 * keep one delivery order and one routing rule.
 *
 ********************************************************************/

'use strict';

const { envelopeFor } = require('./coin_map.js');

class ConfirmedFrames {

    onConfirmedPending(coin, row) {
        this.queueMempoolFrame(coin, () => this.emitConfirmedPending(coin, row));
    }

    onConfirmedIndexed(coin, row) {
        this.queueMempoolFrame(coin, () => this.emitConfirmedIndexed(coin, row));
    }

    async emitConfirmedPending(coin, row) {
        const info = envelopeFor(coin);
        if (!info) return;
        const destinations = await this.matchMempoolDestinations(coin, row);
        const data = {
            tx_hash: row.tx_hash ?? null,
            source: row.source ?? null,
            action: row.action ?? null,
            data: row.data ?? null,
            block_index: row.block_index ?? null,
            block_time: row.block_time ?? null,
            destinations,
            indexer: row.indexer || { last_block: null, state: null, wait_clears_at: null }
        };
        this.broadcastConfirmedFrame(coin, row, destinations,
            this.mempoolEvent('TX_CONFIRMED', info, data));
    }

    async emitConfirmedIndexed(coin, row) {
        const info = envelopeFor(coin);
        if (!info) return;
        const destinations = await this.matchMempoolDestinations(coin, row);
        const data = {
            tx_hash: row.tx_hash ?? null,
            source: row.source ?? null,
            action: row.action ?? null,
            block_index: row.block_index ?? null,
            destinations
        };
        this.broadcastConfirmedFrame(coin, row, destinations,
            this.mempoolEvent('TX_INDEXED', info, data));
    }

    // Send one frame to the global mempool channel and every matching address.
    broadcastConfirmedFrame(coin, row, destinations, event) {
        const eventForClient = (client) =>
            this.recipientAddressEvent(event, destinations, coin, client);
        if (row.source)
            this.broadcastToChannel(coin, 'address', event, row, row.source, eventForClient);
        for (const destination of destinations)
            this.broadcastToChannel(coin, 'address', event, row, destination, eventForClient);
        this.broadcastToChannel(coin, 'mempool', event, row);
    }
}

module.exports = ConfirmedFrames.prototype;
