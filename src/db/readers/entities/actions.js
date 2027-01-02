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
 * XChain Explorer - the action and transaction reads
 *
 * One part of src/db/readers/entities.js (the entry composes it through
 * composeReaderParts). One action by index, the paged action and history
 * feeds, and the three reads that answer for a transaction: the composed
 * detail, the public key recovered from it and its raw row.
 *
 * Transactions travel with actions because an action IS the payload of a
 * transaction here: the tx reads exist to answer "what did this hash do",
 * and they resolve it through the same action rows the feeds above serve.
 *
 * Authored as a class body whose prototype is exported, like every other
 * family under src/db/: `this` is the Database instance at call time, and the
 * methods reach Database.prototype non-enumerable, by descriptor.
 *
 ********************************************************************/

'use strict';

const { DbInputError, DbQueryError } = require('../../shared.js');
const { withLinkedTokens } = require('../action_detail_io/file_links.js');
const { canonicalTransactionHash } = require('../../../lib/transaction_hash.js');

async function findPendingTransaction(db, config) {
    let search = String(config.data.search).toLowerCase();
    let row;
    try {
        row = await db.getDecoderMempoolTransaction(config, search);
    } catch(_){
        throw new DbQueryError('DECODER_MEMPOOL_UNAVAILABLE: decoder mempool is configured but not answering for ' + config.coin);
    }
    let decoded = row && !row.lookup_incomplete
        ? db.decodeMempoolRowCached(config, row) : null;
    if(!decoded) return null;
    const result = {
        tx_hash: decoded.tx_hash,
        source: decoded.source,
        tx_index: null,
        block_index: null,
        timestamp: decoded.first_seen,
        pending: true,
        tx_data: decoded.data,
        actions: [{ action_index: null, action: decoded.action }]
    };
    if(config.data.query && config.data.query.view === 'summary'){
        delete result.tx_data;
        result.compact = true;
        result.tx_data_preview = decoded.data == null ? null : String(decoded.data).slice(0, 512);
        result.tx_data_length = decoded.data == null ? 0 : String(decoded.data).length;
    }
    return result;
}

function primaryAction(actions) {
    return actions.reduce((current, candidate) => {
        if(current === null) return candidate;

        const currentExecute = current.action === 'EXECUTE';
        const candidateExecute = candidate.action === 'EXECUTE';
        if(currentExecute !== candidateExecute)
            return candidateExecute ? candidate : current;

        return Number(candidate.action_index) < Number(current.action_index)
            ? candidate
            : current;
    }, null);
}

async function readTransactionRow(db, config) {
    const where = {
        tx_hash: ' AND t1.hash=?',
        tx_index: ' AND m.tx_index=?'
    }[config.data.type] || '';
    const compact = config.data.query && config.data.query.view === 'summary';
    const payloadFields = compact
        ? `LEFT(m.data, 512) as _transaction_data_preview,
                        CHAR_LENGTH(m.data) as _transaction_data_length`
        : 'm.data as _transaction_data';
    const query = `SELECT
                        m.tx_index,
                        t1.hash as tx_hash,
                        b1.block_index,
                        b1.block_time as timestamp,
                        a1.address as source,
                        m.fee as _transaction_fee,
                        ${payloadFields}
                    FROM
                        transactions m
                        LEFT  JOIN index_transactions t1 ON (t1.id=m.tx_hash_id)
                        LEFT  JOIN index_addresses    a1 ON (a1.id=m.source_id)
                        INNER JOIN blocks             b1 ON (b1.block_index=m.block_index)
                    WHERE
                        ${config.data.sql.where.data}${where}
                    LIMIT 1`;
    const results = await db.doQuery(config, query, [config.data.search]);
    return results && results.length ? results[0] : null;
}

async function readTransactionActions(db, config, txIndex) {
    if(!txIndex) return [];
    const query = `SELECT
                        m.action_index,
                        a1.action
                    FROM
                        actions m
                        LEFT  JOIN index_actions a1 ON (a1.id=m.action_id)
                    WHERE
                        m.tx_index=?
                    ORDER BY m.action_index DESC `;
    const results = await db.doQuery(config, query, [txIndex]);
    return results && results.length ? results : [];
}

function attachTransactionRow(data, row) {
    const {
        _transaction_fee: fee,
        _transaction_data: transactionData,
        _transaction_data_preview: transactionDataPreview,
        _transaction_data_length: transactionDataLength,
        ...publicRow
    } = row;
    Object.assign(data, publicRow);
    return {
        fee,
        data: transactionData,
        preview: transactionDataPreview,
        length: transactionDataLength
    };
}

function markedPayloadPreview(value, length){
    if(value == null) return null;
    const preview = String(value);
    if(Number(length) <= preview.length) return preview;
    const candidate = preview.slice(0, 509);
    const boundary = candidate.lastIndexOf('|');
    return `${boundary > 0 ? candidate.slice(0, boundary + 1) : candidate}...`;
}

function attachTransactionPayload(db, config, data, txData) {
    const compact = config.data.query && config.data.query.view === 'summary';
    if(compact){
        const preview = txData && txData.preview !== undefined
            ? txData.preview : txData && txData.data;
        data.compact = true;
        data.tx_data_length = Number(txData && txData.length);
        if(!Number.isFinite(data.tx_data_length))
            data.tx_data_length = db.util.isNull(txData && txData.data) ? 0 : String(txData.data).length;
        data.tx_data_preview = db.util.isNull(preview)
            ? null : markedPayloadPreview(String(preview).slice(0, 512), data.tx_data_length);
    } else {
        data.tx_data = (!db.util.isNull(txData)) ? txData.data : null;
    }
    // The decoder saves 0 for every fee without measuring it, so 0 means not known.
    data.network_fee = txData && Number(txData.fee) > 0 ? Number(txData.fee) : null;
}

async function summarizeTransaction(db, config, data) {
    const includePrimary = config.data.query
        && config.data.query.include === 'primary_action';
    const options = includePrimary
        ? { includeActionData: true, bulkReads: true }
        : { bulkReads: true };
    const summary = await db.getActionSummaryData(config, data.actions, options);
    data.actions = includePrimary ? summary.actions : summary;
    if(includePrimary){
        const selected = primaryAction(data.actions);
        if(selected){
            data.primary_action = config.data.query.view === 'summary'
                ? await db.getCompactActionData(config, selected.action_index)
                : summary.actionData.get(Number(selected.action_index));
        }
    }
}

class EntityActionReaders {
    /******************************************************************
     *
     * API Endpoints
     * 
     *****************************************************************/



    /******************************************************************
     * XChain API Misc Endpoints
     * 
     * Endpoints                              Method Name      Query Types
     * -----------------------------------------------------------------
     * /{COIN}/api/action/{QUERY}             getAction       action_index
     * /{COIN}/api/address/{QUERY}            getAddress      address
     * /{COIN}/api/balances/{QUERY}/{TYPE}    getBalances     address
     * /{COIN}/api/block/{QUERY}              getBlock        block
     * /{COIN}/api/credits/{QUERY}/{TYPE}     getCredits      block, address
     * /{COIN}/api/debits/{QUERY}/{TYPE}      getDebits       block, address
     * /{COIN}/api/escrows/{QUERY}/{TYPE}     getEscrows      block, address
     * /{COIN}/api/history/{QUERY}/{TYPE}     getHistory      block, address, token
     * /{COIN}/api/holders/{QUERY}            getHolders      token
     * /{COIN}/api/mempool/{QUERY}/{TYPE}     getMempool      address, token,
     * /{COIN}/api/network                    getNetwork
     * /{COIN}/api/status                     getStatus
     * /{COIN}/api/token/{QUERY}              getToken        token
     * /{COIN}/api/transaction/{QUERY}/{TYPE} getTransaction  tx_hash, tx_index
     *
     * /api/mempool TYPE=address matches a source or a parsed SEND destination.
     * Compacted SEND destinations are matched by forward-resolving the queried
     * address to its index id once per request.
     ******************************************************************/

    async getAction(config){
        // getActionData has no not-found return of its own: when getActionType
        // finds no `actions` row, getActionData still falls through to a
        // truthy all-null baseline object ({credits, debits, escrows, fee:
        // null}), so wrapping that as [data] answered 200 with a body of
        // nulls instead of the 404 getBlock and getCheckpoint give a missing
        // index (their not-found is [null]). A bug report misread that
        // 200-with-nulls, hit under rapid reads, as a rate limit; it was this
        // branch. Resolve the type here first and match that convention.
        //
        // This runs getActionType twice on a hit, since getActionData
        // resolves it again from its own preload logic below - accepted,
        // because the expensive path is unaffected and a not-found now takes
        // the cheap one instead of the whole getActionData detail fan-out.
        let type = await this.getActionType(config, config.data.search);
        if(this.util.isNull(type))
            return [null];
        let view = config.data.query && config.data.query.view;
        let compact = view === 'summary';
        let data = view === 'rows'
            ? await this.getActionRowsData(config)
            : view === 'payload'
            ? await this.getActionPayloadData(config, config.data.search)
            : compact
            ? await this.getCompactActionData(config, config.data.search)
            : await this.getActionData(config, config.data.search);
        return [await withLinkedTokens(this, config, view, data)];
    }

    // The RAW action feed: one row per row of `actions`, which is the only surface
    // that claims to enumerate the chain action by action. That claim is why the
    // join shape here is load-bearing.
    //
    // `blocks` hangs off the ACTION's own m.block_index and `transactions` is a
    // LEFT join, the same tx-less-safe shape getHistory, getAttestations and
    // getActionsSince already use. A SYSTEM-INJECTED action (the Tier-4 families:
    // *_EXPIRE, *_MATCH, DISPENSE, DISPENSER_CLOSE, CROSS_SETTLE, and a
    // mirror-applied ATTEST v1 response) carries a real action_index and a real
    // block_index but a NULL tx_index and NO transactions row at all, so reaching
    // blocks through an INNER-joined transactions did not degrade such a row, it
    // DELETED it from the feed.
    //
    // That deletion is INVISIBLE to a caller: the JSON stays well-formed, the
    // paging stays consistent, `total` agrees with the rows returned, and the rows
    // are simply not there - so every consumer enumerating the chain through this
    // feed under-counted with no way to tell (measured on regtest: 483 rows served
    // against a highest action_index of 496). tx_hash and tx_index come back NULL
    // for those rows, which is what they are.
    //
    // tx_index is selected from m (the action's own column) rather than from t1, so
    // it survives a missing transactions row on its own terms instead of depending
    // on a join that may not resolve.
    async getActions(config){
        let sql   = config.data.sql;
        let q     = (config.data.query) ? config.data.query : {};
        let args  = [];
        let extra = '';
        if (!this.util.isNull(q.blockIndex)) {
            // Bind one exact non-negative block height, never a coerced prefix.
            if(!this.util.isSafeIntegerParam(q.blockIndex))
                throw new DbInputError('Invalid block_index', 'INVALID_BLOCK_INDEX');
            extra += ' AND b1.block_index=?';
            args.push(Number(q.blockIndex));
        }
        if (!this.util.isNull(q.txid)) {
            const canonical = canonicalTransactionHash(q.txid);
            if(canonical === false)
                throw new DbInputError('Invalid transaction hash', 'INVALID_TX_HASH');
            extra += ' AND t2.hash=?';
            args.push(canonical);
        }
        if (!this.util.isNull(q.tick)) {
            extra += ` AND m.action_index IN (
                            SELECT ma.action_index FROM mappings_actions ma
                            INNER JOIN index_tickers it ON it.id=ma.id
                            WHERE ma.type_id=1 AND it.tick=?)`;
            args.push(q.tick);
        }
        let count = `SELECT
                        count(*) as total
                    FROM
                        actions m
                        INNER JOIN blocks             b1 ON (b1.block_index=m.block_index)
                        LEFT  JOIN transactions       t1 ON (t1.tx_index=m.tx_index)
                        LEFT  JOIN index_transactions t2 ON (t2.id=t1.tx_hash_id)
                    WHERE ` + sql.where.data + extra;
        let query = `SELECT
                        m.action_index,
                        a1.action,
                        m.action_format,
                        a2.address as source,
                        b1.block_index,
                        b1.block_time as timestamp,
                        t2.hash as tx_hash,
                        m.tx_index
                    FROM
                        actions m
                        INNER JOIN blocks             b1 ON (b1.block_index=m.block_index)
                        LEFT  JOIN transactions       t1 ON (t1.tx_index=m.tx_index)
                        LEFT  JOIN index_actions      a1 ON (a1.id=m.action_id)
                        LEFT  JOIN index_addresses    a2 ON (a2.id=COALESCE(m.source_id, t1.source_id))
                        LEFT  JOIN index_transactions t2 ON (t2.id=t1.tx_hash_id)
                    WHERE ` + sql.where.data + extra + sql.where.offset + `
                    ORDER BY m.action_index ` + sql.order + `
                    LIMIT ` + sql.limit;
        return [query, args, count];
    }

    // Get history information for a given address
    async getHistory(config){
        let [data, count] = await this.getHistoryData(config);
        return [data, null, count];
    }

    async getTransaction(config){
        const data = { actions: [] };
        const row = await readTransactionRow(this, config);
        let txData;
        if(row){
            txData = attachTransactionRow(data, row);
            if(config.data.query && config.data.query.view === 'payload')
                return [{ tx_data: txData.data == null ? null : txData.data }];
            data.actions = await readTransactionActions(this, config, data.tx_index);
        } else if(config.data.type=='tx_hash'){
            const pending = await findPendingTransaction(this, config);
            if(pending){
                if(config.data.query && config.data.query.view === 'payload')
                    return [{ tx_data: pending.tx_data ?? pending.tx_data_preview ?? null }];
                return [pending];
            }
        }
        if(!row)
            txData = await this.getTransactionData(config, data.tx_hash);
        attachTransactionPayload(this, config, data, txData);
        await summarizeTransaction(this, config, data);
        return [data];
    }

    async getPublicKey(config){
        let data = null;
        let query = `SELECT
                        p.pubkey
                    FROM
                        pubkeys p
                        INNER JOIN index_addresses a ON (a.id=p.address_id)
                    WHERE
                        a.address=?
                    LIMIT 1`;
        let results = await this.doQuery(config, query, [config.data.search]);
        if(results && results.length)
            data = results[0];
        return [data];
    }

    async getTransactionData(config, hash){
        let data = null;
        let query = `SELECT
                        t1.tx_index,
                        t1.block_index,
                        t2.hash,
                        t1.fee,
                        t1.data
                    FROM
                        transactions t1
                        INNER JOIN index_transactions t2 ON (t2.id=t1.tx_hash_id)
                    WHERE
                        t2.hash=?
                    LIMIT 1`;
        let results = await this.doQuery(config, query, [hash]);
        if(results && results.length)
            data = results[0];
        return data;
    }
}

module.exports = EntityActionReaders.prototype;
