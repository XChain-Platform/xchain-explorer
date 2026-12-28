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
 * XChain Explorer - Change Detector, entity updates
 *
 * The ADDRESS_UPDATE, TOKEN_UPDATE, DISPENSER_UPDATE and MARKET_UPDATE emits a
 * new action triggers for entities that have a subscriber, and the per-poll
 * read cache that keeps them to one read per entity.
 *
 * HOW THIS ATTACHES
 *
 * Authored as a class body and exported as that class's prototype, so
 * change_detector.js can copy the methods onto ChangeDetector.prototype by
 * descriptor. Nothing here is ever instantiated: `this` is the ChangeDetector
 * instance at call time, exactly as it was when the methods sat inline. The
 * per-entity-type steps are plain module functions, so the detector's method
 * surface is the same set of names it always had.
 *
 ********************************************************************/

'use strict';

const { FRAME_TYPES } = require('../broadcaster/frame_types.js');

const { getLogger } = require('../../observability');
const log = getLogger();

// Dispenser-family actions that can change a dispenser snapshot. A cancel or edit is
// stored under the name the indexer renames its DISPENSER row to (DISPENSER_CANCEL /
// DISPENSER_EDIT, xchain-indexer actions/dispenser/settle.js), so this set tracks that file.
const DISPENSER_REFRESH_ACTIONS = new Set([
    'DISPENSE', 'DISPENSER', 'DISPENSER_CANCEL', 'DISPENSER_CLOSE', 'DISPENSER_EDIT', 'DISPENSER_EXPIRE'
]);

// Actions after which the indexer may rewrite the `markets` row MARKET_UPDATE reads: its order
// scan (ORDER_CANCEL is a renamed ORDER row) plus every order or coinpay status writer
// (xchain-indexer db/markets/market_pairs.js). ORDER_EDIT writes no status row, so it is absent.
const MARKET_REFRESH_ACTIONS = new Set([
    'ORDER', 'ORDER_MATCH', 'ORDER_EXPIRE', 'ORDER_CANCEL',
    'COINPAY', 'COINPAY_EXPIRE', 'SWEEP', 'CROSS_SETTLE',
    'SWAP', 'SWAP_MATCH'
]);

class EntityUpdates {

    // Read an entity's enrichment info at most once per poll. `map` is one of the
    // per-poll caches built in checkCoin; a cache miss runs `loader` and stores its
    // result (including null), a hit returns the stored value without a DB round-trip.
    // A loader that throws is NOT cached and propagates to the caller's try/catch, so
    // the per-entity non-fatal skip behaviour is unchanged. When no cache is supplied
    // (e.g. a direct/legacy call) the loader always runs, preserving old behaviour.
    async entityRead(map, key, loader) {
        if (!map) return await loader();
        if (map.has(key)) return map.get(key);
        const value = await loader();
        map.set(key, value);
        return value;
    }

    // Emit entity updates when a new action touches something a client subscribed to.
    // Nothing is read for an entity with no subscriber, which is what keeps a busy
    // chain's poll from turning into one DB round-trip per action per entity.
    async emitEntityUpdates(coin, config, action, entityCache) {
        if (!this.channelManager) return;
        const cache = entityCache || null;

        // Only addresses someone is watching, and only when this action names one of
        // them as its source or one of its destinations, or moved its balance in the
        // ledger (the only record of the parties to an action the indexer mints itself).
        const subscribedAddresses = this.channelManager.getSubscribedAddresses(coin);
        if (subscribedAddresses.size > 0) {
            await emitAddressUpdates(this, coin, config, action, cache, subscribedAddresses);
        }

        // Token updates go out only when a tick has a subscriber, for the ticks
        // tokenTicksToRefresh names (the action-type list, then the ledger rows).
        const subscribedTicks = this.channelManager.getSubscribedTicks(coin);
        if (subscribedTicks.size > 0) {
            const ticks = await tokenTicksToRefresh(this, config, action, cache, subscribedTicks);
            if (ticks.length > 0) await emitTokenUpdates(this, coin, config, action, cache, ticks);
        }

        // Resolve the one dispenser this action touched before refreshing it. A failed
        // lookup falls back to every subscriber so a transient read cannot hide a change.
        const subscribedDispensers = this.channelManager.getSubscribedDispensers(coin);
        if (subscribedDispensers.size > 0 && DISPENSER_REFRESH_ACTIONS.has(action.action)) {
            const dispensers = await dispensersToRefresh(this, config, action, subscribedDispensers);
            if (dispensers.length > 0)
                await emitDispenserUpdates(this, coin, config, cache, dispensers);
        }

        // Same gate for markets, keyed by the tick pair and limited to the actions after
        // which the indexer may have refreshed a market's row (MARKET_REFRESH_ACTIONS).
        const subscribedMarkets = this.channelManager.getSubscribedMarkets(coin);
        if (subscribedMarkets.length > 0 && MARKET_REFRESH_ACTIONS.has(action.action)) {
            await emitMarketUpdates(this, coin, config, cache, subscribedMarkets);
        }
    }
}

// ADDRESS_UPDATE for each subscribed address the action names as its source or
// one of its destinations (the plural field getActionsSince attaches; no producer
// sets a singular `destination`, the parties NEW_ACTION routes on in onAction), or
// whose credit, debit or escrow rows the action wrote. Order and swap matches and the
// expiry passes carry no source, so their balance changes are reachable only there.
async function emitAddressUpdates(detector, coin, config, action, cache, subscribedAddresses) {
    const involvedAddresses = new Set();
    const destinations = Array.isArray(action.destinations) ? action.destinations : [];
    const ledgerAddresses = await ledgerAddressesOf(detector, config, action, cache);
    for (const party of [action.source, ...destinations, ...(ledgerAddresses || [])]) {
        if (party && subscribedAddresses.has(party)) involvedAddresses.add(party);
    }

    for (const addr of involvedAddresses) {
        try {
            const balances = await detector.entityRead(cache && cache.addr, addr, () => detector.db.getAddressBalances(config, addr));
            detector.emit('entity_update', coin, {
                type:    FRAME_TYPES.ADDRESS_UPDATE,
                channel: 'address',
                data: {
                    address:           addr,
                    balances:          balances || [],
                    last_action_index: action.action_index
                }
            });
        } catch (e) {
            // Non-fatal
        }
    }
}

// Action types that refresh every subscribed tick. XBRIDGE is here because its
// locks, burns and settle legs move supply and holders of the bridged token; SWEEP
// moves every balance of its source in its own single row; ISSUE can change supply
// or metadata with no ledger row behind it.
const TOKEN_REFRESH_ALL_ACTIONS = new Set(['ISSUE', 'MINT', 'DESTROY', 'SEND', 'AIRDROP', 'DIVIDEND', 'XBRIDGE', 'SWEEP']);

// The subscribed ticks this action may have changed. A listed type refreshes them
// all; any other action refreshes the ticks its credit, debit and escrow rows moved
// (DISPENSE, ORDER_MATCH, STAKE, fee debits, ...), matched case-insensitively
// because a subscriber may spell a tick in any case.
async function tokenTicksToRefresh(detector, config, action, cache, subscribedTicks) {
    if (TOKEN_REFRESH_ALL_ACTIONS.has(action.action)) return [...subscribedTicks];
    const moved = await ledgerTicksOf(detector, config, action, cache);
    if (!moved || moved.size === 0) return [];
    const folded = new Set([...moved].map((tick) => tick.toLowerCase()));
    return [...subscribedTicks].filter((tick) => folded.has(String(tick).toLowerCase()));
}

// The ticks one action moved, from one ledger read per poll covering the whole
// batch (cache.ledger, filled in emitNewActions). Null when there is no batch or
// the read failed, which leaves only the listed types refreshing, as before.
async function ledgerTicksOf(detector, config, action, cache) {
    const ledger = cache && cache.ledger;
    if (!ledger || typeof detector.db.getActionLedgerTicks !== 'function') return null;
    if (ledger.ticks === undefined) {
        try {
            ledger.ticks = await detector.db.getActionLedgerTicks(config, ledger.actions.map((a) => a.action_index));
        } catch (e) {
            ledger.ticks = null;
            log.warn('CHANGE_DETECTOR_LEDGER_TICKS_FAILED', { coin: config.coin, err: e && e.message });
        }
    }
    return ledger.ticks ? ledger.ticks.get(String(action.action_index)) || null : null;
}

// The addresses one action moved, from one ledger read per poll covering the whole
// batch (cache.ledger, filled in emitNewActions). Null when there is no batch or the
// read failed, which leaves the source and destinations routing as it was.
async function ledgerAddressesOf(detector, config, action, cache) {
    const ledger = cache && cache.ledger;
    if (!ledger || typeof detector.db.getActionLedgerAddresses !== 'function') return null;
    if (ledger.addresses === undefined) {
        try {
            ledger.addresses = await detector.db.getActionLedgerAddresses(config, ledger.actions.map((a) => a.action_index));
        } catch (e) {
            ledger.addresses = null;
            log.warn('CHANGE_DETECTOR_LEDGER_ADDRESSES_FAILED', { coin: config.coin, err: e && e.message });
        }
    }
    return ledger.addresses ? ledger.addresses.get(String(action.action_index)) || null : null;
}

// TOKEN_UPDATE for each of the given subscribed ticks.
async function emitTokenUpdates(detector, coin, config, action, cache, subscribedTicks) {
    for (const tick of subscribedTicks) {
        try {
            const tokenInfo = await detector.entityRead(cache && cache.token, tick, () => detector.db.getTokenInfo(config, tick));
            if (tokenInfo) {
                detector.emit('entity_update', coin, {
                    type:    'TOKEN_UPDATE',
                    channel: 'token',
                    // Spread the full getTokenInfo projection (already loaded
                    // above) so the live frame is a superset of the SNAPSHOT
                    // frame, which spreads the same loader. Hand-picking
                    // supply/holders here made replace-model consumers lose
                    // decimals/description as silent undefined; the sibling
                    // address/market/dispenser channels already keep the two
                    // frame shapes aligned.
                    data: {
                        ...tokenInfo,
                        tick:              tick,
                        last_action_index: action.action_index
                    }
                });
            }
        } catch (e) {
            // Non-fatal
        }
    }
}

async function dispensersToRefresh(detector, config, action, subscribedDispensers) {
    try {
        let index;
        if (action.action === 'DISPENSER') index = action.action_index;
        else if (action.action === 'DISPENSE')
            index = await detector.db.getDispenseDispenserIndex(config, action.action_index);
        else if (action.action === 'DISPENSER_CLOSE' || action.action === 'DISPENSER_EXPIRE') {
            const table = action.action === 'DISPENSER_CLOSE' ? 'dispenser_closes' : 'dispenser_expires';
            index = await detector.db.getDispenserLifecycleDispenserIndex(config, table, action.action_index);
        } else {
            index = await detector.db.getValidDispenserMutationIndex(config, action.action, action.action_index);
        }
        if (index === null || index === undefined) return [];
        const matched = [...subscribedDispensers].find((key) => String(key) === String(index));
        return matched === undefined ? [] : [matched];
    } catch (e) {
        return [...subscribedDispensers];
    }
}

// DISPENSER_UPDATE for the subscribed dispenser this action changed.
async function emitDispenserUpdates(detector, coin, config, cache, subscribedDispensers) {
    for (const dispenserIdx of subscribedDispensers) {
        try {
            const dispenserInfo = await detector.entityRead(cache && cache.dispenser, dispenserIdx, () => detector.db.getDispenserInfo(config, dispenserIdx));
            if (dispenserInfo) {
                detector.emit('entity_update', coin, {
                    type:    'DISPENSER_UPDATE',
                    channel: 'dispenser',
                    data:    dispenserInfo
                });
            }
        } catch (e) {
            // Non-fatal
        }
    }
}

// MARKET_UPDATE for every subscribed tick pair.
async function emitMarketUpdates(detector, coin, config, cache, subscribedMarkets) {
    for (const market of subscribedMarkets) {
        try {
            const marketInfo = await detector.entityRead(cache && cache.market, market.tick1 + ' ' + market.tick2, () => detector.db.getMarketInfo(config, market.tick1, market.tick2));
            if (marketInfo) {
                // Route on the SUBSCRIBED spelling: Broadcaster keys on data.tick1/tick2 and
                // getMarketInfo returns canonical ticks, so a lower-case subscriber got no
                // live frame (same reason as the token channel's `tick: tick`).
                detector.emit('entity_update', coin, {
                    type:    'MARKET_UPDATE',
                    channel: 'market',
                    data:    { ...marketInfo, tick1: market.tick1, tick2: market.tick2 }
                });
            }
        } catch (e) {
            // Non-fatal
        }
    }
}

module.exports = EntityUpdates.prototype;
