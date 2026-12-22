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
 * Frame names emitted outside the lifecycle maps.
 ********************************************************************/

'use strict';

const FRAME_DEFINITIONS = Object.freeze({
    NEW_ACTION: Object.freeze({ type: 'NEW_ACTION', channels: Object.freeze(['actions', 'address']) }),
    ADDRESS_UPDATE: Object.freeze({ type: 'ADDRESS_UPDATE', channels: Object.freeze(['address']) }),
    MEMPOOL_ACTION: Object.freeze({ type: 'MEMPOOL_ACTION', channels: Object.freeze(['address', 'mempool']) }),
    MEMPOOL_REMOVED: Object.freeze({ type: 'MEMPOOL_REMOVED', channels: Object.freeze(['address', 'mempool']) }),
    TX_CONFIRMED: Object.freeze({ type: 'TX_CONFIRMED', channels: Object.freeze(['address', 'mempool']) }),
    TX_INDEXED: Object.freeze({ type: 'TX_INDEXED', channels: Object.freeze(['address', 'mempool']) })
});

const FRAME_TYPES = Object.freeze(Object.fromEntries(Object.entries(FRAME_DEFINITIONS)
    .map(([name, definition]) => [name, definition.type])));

function channelTypes(channel) {
    return Object.freeze(Object.values(FRAME_DEFINITIONS)
        .filter(definition => definition.channels.includes(channel))
        .map(definition => definition.type));
}

const ADDRESS_CHANNEL_FRAME_TYPES = channelTypes('address');
const MEMPOOL_CHANNEL_FRAME_TYPES = channelTypes('mempool');

module.exports = { FRAME_DEFINITIONS, FRAME_TYPES, ADDRESS_CHANNEL_FRAME_TYPES, MEMPOOL_CHANNEL_FRAME_TYPES };
