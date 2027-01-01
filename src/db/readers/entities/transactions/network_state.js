/*********************************************************************
 *
 * Copyright © 2025–2026 Dankest, LLC
 * SPDX-License-Identifier: AGPL-3.0-or-later
 *
 * XChain Explorer - transaction state outside the action decoder
 *
 ********************************************************************/

'use strict';

const { readTrackerTxBlock } = require('../../../../connectors/utxo_tracker.js');
const { readEncoderTxStatus } = require('../../../../connectors/encoder.js');

// Each coin's setting is read by its full name, so a search for the name finds it.
function trackerUrls(env){
    return {
        BTC:   env.UTXO_TRACKER_URL_BTC,
        TBTC:  env.UTXO_TRACKER_URL_TBTC,
        RBTC:  env.UTXO_TRACKER_URL_RBTC,
        LTC:   env.UTXO_TRACKER_URL_LTC,
        TLTC:  env.UTXO_TRACKER_URL_TLTC,
        RLTC:  env.UTXO_TRACKER_URL_RLTC,
        DOGE:  env.UTXO_TRACKER_URL_DOGE,
        TDOGE: env.UTXO_TRACKER_URL_TDOGE,
        RDOGE: env.UTXO_TRACKER_URL_RDOGE
    };
}

function statusEncoderUrls(env){
    return {
        BTC:   env.ENCODER_STATUS_URL_BTC,
        TBTC:  env.ENCODER_STATUS_URL_TBTC,
        RBTC:  env.ENCODER_STATUS_URL_RBTC,
        LTC:   env.ENCODER_STATUS_URL_LTC,
        TLTC:  env.ENCODER_STATUS_URL_TLTC,
        RLTC:  env.ENCODER_STATUS_URL_RLTC,
        DOGE:  env.ENCODER_STATUS_URL_DOGE,
        TDOGE: env.ENCODER_STATUS_URL_TDOGE,
        RDOGE: env.ENCODER_STATUS_URL_RDOGE
    };
}

function trackerBase(env, coin){
    return env && (trackerUrls(env)[coin] || env.UTXO_TRACKER_URL) || null;
}

// Names one coin's own encoder. The shared ENCODER_URL is not used here: it is
// one address for every coin and may be the rate-limited public one.
function statusEncoderBase(env, coin){
    return statusEncoderUrls(env)[coin] || null;
}

function confirmations(block){
    const height = Number(block && block.block_height);
    const tip = Number(block && block.sync &&
        (block.sync.committed_height ?? block.sync.tracker_height));
    return Number.isSafeInteger(height) && Number.isSafeInteger(tip) && tip >= height
        ? tip - height + 1 : null;
}

async function confirmedRow(db, config, block, decoderTip){
    const height = Number(block.block_height);
    // Until the decoder has read this block, nothing says it holds no action.
    if(!(Number(decoderTip) >= height)) return { state: 'confirmed_indexing', block_index: height };
    let blockTime = null;
    try { blockTime = await db.getDecoderBlockTime(config, height); } catch(_){ blockTime = null; }
    return {
        state: 'confirmed', block_index: height, block_time: blockTime,
        confirmations: confirmations(block)
    };
}

async function readNetworkTxState(db, config, hash, decoderTip){
    const env = db.configInfo && db.configInfo.env || {};
    const base = trackerBase(env, config.coin);
    if(!base) return null;
    const tracked = await readTrackerTxBlock({
        base, txid: hash, client: config.clientIp, coin: config.coin, env
    });
    if(!tracked.available) return { state: 'unavailable' };
    if(tracked.block) return confirmedRow(db, config, tracked.block, decoderTip);
    const encoder = statusEncoderBase(env, config.coin);
    const encoderStatus = await readEncoderTxStatus({
        base: encoder, coin: config.coin, txid: hash, client: config.clientIp
    });
    if(encoderStatus === 'mempool') return { state: 'unconfirmed' };
    // With no encoder to ask, the caller's own reading of the mempool stands.
    if(!encoder) return null;
    if(encoderStatus === 'unknown') return { state: 'unknown' };
    return { state: 'unavailable' };
}

// A transaction seen waiting is dropped only once the network does not hold it.
function goneFromMempool(row, network){
    if(network && network.block_index != null)
        return { state: 'confirmed_indexing', row: Object.assign({}, row, { block_index: network.block_index }) };
    const state = network && (network.state === 'unconfirmed' || network.state === 'unavailable')
        ? network.state : 'dropped';
    return { state, row };
}

// A block the indexer has passed without indexing the hash holds no action for it.
function passedByIndexer(indexer, network){
    const height = network && network.block_index;
    return height != null && Number(indexer && indexer.last_block) >= Number(height);
}

// The state of a hash in none of this explorer's own sources.
function unseenState(network, partial, unread){
    const state = network && network.state || (partial ? 'unavailable' : 'unknown');
    // A failed decoder lookup cannot show that a mined transaction holds no action.
    return unread && state === 'confirmed' ? 'unavailable' : state;
}

module.exports = { readNetworkTxState, goneFromMempool, passedByIndexer, unseenState, trackerBase, confirmations };
