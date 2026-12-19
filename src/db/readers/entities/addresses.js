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
 * XChain Explorer - the address reads and the per-address feeds
 *
 * One part of src/db/readers/entities.js (the entry composes it through
 * composeReaderParts). One address with the tracker info the UTXO tracker
 * adds to it, and the five paged feeds a balance sheet is made of:
 * balances, credits, debits, escrows and the per-token holder list.
 *
 * The holder list sits here rather than with the token reads because it is
 * keyed and paged by address the way the other four are; the token page
 * reads it, but every column it selects is an address column.
 *
 * Authored as a class body whose prototype is exported, like every other
 * family under src/db/: `this` is the Database instance at call time, and the
 * methods reach Database.prototype non-enumerable, by descriptor.
 *
 ********************************************************************/

'use strict';

const { readTrackerInfo } = require('../../../connectors/utxo_tracker.js');
const { listQueryArgs, pagedRowQuery } = require('../../query_sql/data_rows.js');
const { countTotal } = require('../../query_sql/data_totals.js');
const { columnsPresent } = require('../../schema_probe.js');

// The total order of a credit, debit or escrow list. An action writes several rows,
// so the row's own columns break action_index ties and a page edge never splits or
// repeats one; both transports page these lists by row position.
function ledgerRowOrder(dir){
    return ['m.action_index', 'm.address_id', 'm.tick_id', 'm.amount']
        .map((col) => col + ' ' + dir).join(', ');
}

// Fill the figures a usable tracker reading carries into the address payload.
async function applyTrackerInfo(reader, config, data, info){
    // A tracker that is behind its node, halted or serving a stale tip still answers /info
    // with figures, but they are not a reading of the chain. Its own sync verdict decides:
    // synced === false is answered as unavailable, as the spend path refuses the same state.
    // A body with no sync object (an older tracker) keeps its figures.
    const trackerSynced = !(info && info.sync && info.sync.synced === false);
    if(info && info.balances && info.utxos && trackerSynced){
        data.type     = info.type || null;
        data.balances = {
            confirmed: info.balances.confirmed,
            pending:   info.balances.pending,
            received:  info.balances.received,
            immature:  info.balances.immature ?? null
        };
        data.utxos = {
            confirmed: info.utxos.confirmed,
            pending:   info.utxos.pending
        };
        data.tracker_available = true;
        if(info.mempool_ready !== undefined) data.mempool_ready = info.mempool_ready;
        // Estimated fiat value of the confirmed balance: confirmed amount * live USD price
        // (null on testnet/regtest or when the hub oracle has no price for this coin).
        let price = await reader.getCoinPriceUsd(config);
        data.estimated_value = {
            btc: data.balances.confirmed,
            usd: (price != null && data.balances.confirmed != null)
                ? reader.util.bcmul(String(data.balances.confirmed), String(price), 2)
                : null
        };
    }
}

function holdersPagePrepared(config){
    return config.type === 'explorer' || Number.isInteger(config.data.sql.apiOffset);
}

async function runHoldersPage(reader, config, query, count){
    const baseArgs = listQueryArgs(reader, config, null);
    const [rowQuery, rowArgs] = pagedRowQuery(config, query, baseArgs);
    const [rows, total] = await Promise.all([
        reader.doQuery(config, rowQuery, rowArgs),
        countTotal(reader, config, count, baseArgs)
    ]);
    return [rows, null, total];
}

class EntityAddressReaders {
    // TODO: pull balance data from the utxo-tracker API instead of placeholder values
    async getAddress(config){
        const address = config.data.search;
        // Native-coin balance / UTXO figures come from this coin's xchain-utxo-tracker (the
        // explorer is DB-only and never talks to a node). When no tracker is configured for the
        // coin or it is unreachable, the fields stay null and the page shows "Unavailable" rather
        // than the old hardcoded placeholder values. See getAddressTrackerInfo().
        let data = {
            address: address,
            type: null,
            balances: { confirmed: null, pending: null, received: null, immature: null },
            utxos: { confirmed: null, pending: null },
            estimated_value: { btc: null, usd: null },
            tracker_available: false
        };
        const [info, controllers, addressId] = await Promise.all([
            this.getAddressTrackerInfo(config, address),
            this.getAddressControllerBindings(config, address),
            this.getCompactableAddressId(config, address)
        ]);
        await applyTrackerInfo(this, config, data, info);
        // Controller bindings still gating this address's native actions
        // (protocol/controller-bound-tokens.md). [] when nothing gates.
        data.controllers = controllers;
        // Surface the immutable index_addresses id (mirrors how getToken surfaces
        // tick_id in info). The SDK address compactor reads info.address_id to rewrite
        // an address to its smaller ^<id> wire form (see xchain-sdk addressResolver.js).
        // F3 (id-determinism): expose it ONLY when the id is in the DETERMINISTIC set
        // (block_index IS NOT NULL). An out-of-band id (recovery pre-seed, pre-F1a) is not
        // reproducible across nodes, so the SDK must never compact an address to it; the
        // indexer's resolveAddressRef rejects such a ^id anyway, this stops the leak at the
        // source. getCompactableAddressId, NOT getAddressId (the internal string<->id
        // resolver), so display/lookup paths are unaffected. null => SDK emits the full address.
        data.info = {
            address:    config.data.search,
            address_id: (addressId !== null && addressId !== undefined) ? Number(addressId) : null
        };
        return [data];
    }

    // Live native-coin balance / UTXO info for an address from this coin's xchain-utxo-tracker.
    // The explorer is DB-only and never talks to a node, so it asks the tracker's read API. The
    // base URL is per coin (each tracker instance is single-coin): UTXO_TRACKER_URL_<CODE> (e.g.
    // UTXO_TRACKER_URL_BTC, UTXO_TRACKER_URL_TBTC), falling back to a generic UTXO_TRACKER_URL.
    // The tracker's GET /info/<address> response already matches the address-page shape
    // (type + balances{confirmed,pending,received,immature} + utxos{confirmed,pending}, full-precision
    // decimal strings). Returns null when no tracker is configured for this coin or it is
    // unreachable, so getAddress can fall back to an honest "Unavailable" instead of fake values.
    // The read is charged to the end client (config.clientIp) against the explorer's
    // fair-share tracker budget, so one client's batches cannot blank another's answers;
    // see connectors/utxo_tracker.js.
    async getAddressTrackerInfo(config, address){
        const code = config.coin;
        const env  = this.configInfo.env;
        const base = env['UTXO_TRACKER_URL_' + code] || env.UTXO_TRACKER_URL;
        if(!base || !address) return null;
        return readTrackerInfo({ base, address, client: config.clientIp, coin: code, env });
    }

    async getBalances(config){
        let sql   = config.data.sql;
        let count = `SELECT
                        count(*) as total
                    FROM
                        balances m
                        LEFT  JOIN index_tickers   t1 ON (t1.id=m.tick_id)
                        LEFT  JOIN index_addresses a2 ON (a2.id=m.address_id)
                        INNER JOIN tokens          t4 ON (t4.tick_id=m.tick_id)
                    WHERE ` + sql.where.data;
        let query = `SELECT
                        t1.tick,
                        m.amount,
                        t4.supply,
                        t4.decimals,
                        t4.coin_price
                    FROM
                        balances m
                        LEFT  JOIN index_tickers   t1 ON (t1.id=m.tick_id)
                        LEFT  JOIN index_addresses a2 ON (a2.id=m.address_id)
                        INNER JOIN tokens          t4 ON (t4.tick_id=m.tick_id)
                    WHERE ` + sql.where.data + `
                    ORDER BY t1.tick ` + sql.order + `
                    LIMIT ` + sql.limit;
        return [query, null, count];
    }

    async getCredits(config){
        let sql   = config.data.sql;
        let count = `SELECT
                        count(*) as total
                    FROM
                        credits m
                        INNER JOIN actions            a1 ON (a1.action_index=m.action_index)
                        LEFT  JOIN transactions       t1 ON (t1.tx_index=a1.tx_index)
                        INNER JOIN blocks             b1 ON (b1.block_index=a1.block_index)
                        LEFT  JOIN index_tickers      t2 ON (t2.id=m.tick_id)
                        LEFT  JOIN index_addresses    a2 ON (a2.id=m.address_id)
                        LEFT  JOIN index_actions      a3 ON (a3.id=a1.action_id)
                        LEFT  JOIN index_transactions t3 ON (t3.id=t1.tx_hash_id)
                    WHERE ` + sql.where.data;
        let query = `SELECT
                        m.action_index,
                        t1.tx_index,
                        a2.address,
                        t2.tick,
                        m.amount,
                        a3.action,
                        b1.block_index,
                        b1.block_time as timestamp,
                        t3.hash as tx_hash
                    FROM
                        credits m
                        INNER JOIN actions            a1 ON (a1.action_index=m.action_index)
                        LEFT  JOIN transactions       t1 ON (t1.tx_index=a1.tx_index)
                        INNER JOIN blocks             b1 ON (b1.block_index=a1.block_index)
                        LEFT  JOIN index_tickers      t2 ON (t2.id=m.tick_id)
                        LEFT  JOIN index_addresses    a2 ON (a2.id=m.address_id)
                        LEFT  JOIN index_actions      a3 ON (a3.id=a1.action_id)
                        LEFT  JOIN index_transactions t3 ON (t3.id=t1.tx_hash_id)
                    WHERE ` + sql.where.data + sql.where.offset + `
                    ORDER BY ` + ledgerRowOrder(sql.order) + `
                    LIMIT ` + sql.limit;
        return [query, null, count];
    }

    async getDebits(config){
        let sql   = config.data.sql;
        let count = `SELECT
                        count(*) as total
                    FROM
                        debits m
                        INNER JOIN actions            a1 ON (a1.action_index=m.action_index)
                        LEFT  JOIN transactions       t1 ON (t1.tx_index=a1.tx_index)
                        INNER JOIN blocks             b1 ON (b1.block_index=a1.block_index)
                        LEFT  JOIN index_tickers      t2 ON (t2.id=m.tick_id)
                        LEFT  JOIN index_addresses    a2 ON (a2.id=m.address_id)
                        LEFT  JOIN index_actions      a3 ON (a3.id=a1.action_id)
                        LEFT  JOIN index_transactions t3 ON (t3.id=t1.tx_hash_id)
                    WHERE ` + sql.where.data;
        let query = `SELECT
                        m.action_index,
                        t1.tx_index,
                        a2.address,
                        t2.tick,
                        m.amount,
                        a3.action,
                        b1.block_index,
                        b1.block_time as timestamp,
                        t3.hash as tx_hash
                    FROM
                        debits m
                        INNER JOIN actions            a1 ON (a1.action_index=m.action_index)
                        LEFT  JOIN transactions       t1 ON (t1.tx_index=a1.tx_index)
                        INNER JOIN blocks             b1 ON (b1.block_index=a1.block_index)
                        LEFT  JOIN index_tickers      t2 ON (t2.id=m.tick_id)
                        LEFT  JOIN index_addresses    a2 ON (a2.id=m.address_id)
                        LEFT  JOIN index_actions      a3 ON (a3.id=a1.action_id)
                        LEFT  JOIN index_transactions t3 ON (t3.id=t1.tx_hash_id)
                    WHERE ` + sql.where.data + sql.where.offset + `
                    ORDER BY ` + ledgerRowOrder(sql.order) + `
                    LIMIT ` + sql.limit;
        return [query, null, count];
    }

    async getEscrows(config){
        let sql   = config.data.sql;
        let count = `SELECT
                        count(*) as total
                    FROM
                        escrows m
                        INNER JOIN actions            a1 ON (a1.action_index=m.action_index)
                        LEFT  JOIN transactions       t1 ON (t1.tx_index=a1.tx_index)
                        INNER JOIN blocks             b1 ON (b1.block_index=a1.block_index)
                        LEFT  JOIN index_tickers      t2 ON (t2.id=m.tick_id)
                        LEFT  JOIN index_addresses    a2 ON (a2.id=m.address_id)
                        LEFT  JOIN index_actions      a3 ON (a3.id=a1.action_id)
                        LEFT  JOIN index_transactions t3 ON (t3.id=t1.tx_hash_id)
                    WHERE ` + sql.where.data;
        let query = `SELECT
                        m.action_index,
                        t1.tx_index,
                        a2.address,
                        t2.tick,
                        m.amount,
                        a3.action,
                        b1.block_index,
                        b1.block_time as timestamp,
                        t3.hash as tx_hash
                    FROM
                        escrows m
                        INNER JOIN actions            a1 ON (a1.action_index=m.action_index)
                        LEFT  JOIN transactions       t1 ON (t1.tx_index=a1.tx_index)
                        INNER JOIN blocks             b1 ON (b1.block_index=a1.block_index)
                        LEFT  JOIN index_tickers      t2 ON (t2.id=m.tick_id)
                        LEFT  JOIN index_addresses    a2 ON (a2.id=m.address_id)
                        LEFT  JOIN index_actions      a3 ON (a3.id=a1.action_id)
                        LEFT  JOIN index_transactions t3 ON (t3.id=t1.tx_hash_id)
                    WHERE ` + sql.where.data + sql.where.offset + `
                    ORDER BY ` + ledgerRowOrder(sql.order) + `
                    LIMIT ` + sql.limit;
        return [query, null, count];
    }

    async getHolders(config){
        let sql   = config.data.sql;
        // Guard: for a token-type query, verify the tick exists before joining
        // against the full balances table. Without this check, a nonexistent
        // tick produces a WHERE t3.tick=? that forces a full balances scan (the
        // LEFT JOIN does not short-circuit) which was reported as a DoS-shaped
        // hang; returning [] immediately avoids the scan.
        if(config.data.type === 'token'){
            let tickCheck = await this.doQuery(config,
                `SELECT id FROM index_tickers WHERE tick=? LIMIT 1`,
                [config.data.search]);
            if(!tickCheck || tickCheck.length === 0)
                return [[], null, 0];
        }
        let indexedAmount = await columnsPresent(this, config, 'balances', ['amount_num']);
        // Valid balance rows are positive and zero rows are deleted, so the indexed
        // numeric key needs no ABS. Keep ABS on the legacy VARCHAR fallback.
        let amountOrder = indexedAmount
            ? 'm.amount_num'
            : 'ABS(CAST(m.amount AS DECIMAL(65,18)))';
        if(sql.keyset && !indexedAmount)
            throw new Error('balances.amount_num is required for keyset holder paging');
        let count = `SELECT
                        count(*) as total
                    FROM
                        balances m
                        LEFT  JOIN index_tickers   t3 ON (t3.id=m.tick_id)
                        LEFT  JOIN index_addresses a2 ON (a2.id=m.address_id)
                        INNER JOIN tokens          t4 ON (t4.tick_id=m.tick_id)
                    WHERE ` + sql.where.data;
        let query = `SELECT
                        a2.address,
                        m.address_id AS cursor_address_id,
                        m.id AS cursor_balance_id,
                        m.amount,
                        t3.tick,
                        t4.supply,
                        t4.decimals,
                        t4.coin_price
                    FROM
                        balances m
                        LEFT  JOIN index_tickers   t3 ON (t3.id=m.tick_id)
                        LEFT  JOIN index_addresses a2 ON (a2.id=m.address_id)
                        INNER JOIN tokens          t4 ON (t4.tick_id=m.tick_id)
                    WHERE ` + sql.where.data + sql.where.offset + `
                    ORDER BY ` + amountOrder + ` ` + sql.order + `, m.address_id ` + sql.order + `, m.id ` + sql.order + `
                    LIMIT ` + sql.limit;
        if(!holdersPagePrepared(config))
            return [query, null, count];
        return runHoldersPage(this, config, query, count);
    }
}

module.exports = EntityAddressReaders.prototype;
