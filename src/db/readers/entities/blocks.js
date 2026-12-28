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
 * XChain Explorer - the block reads
 *
 * One part of src/db/readers/entities.js (the entry composes it through
 * composeReaderParts). One block by height or hash, and the paged block
 * list with the per-block action counts the list page renders.
 *
 * The strict height shape lives here rather than in the shared module
 * because these two are the only readers that take a height off a URL and
 * must reject a coerced one before it reaches SQL.
 *
 * Authored as a class body whose prototype is exported, like every other
 * family under src/db/: `this` is the Database instance at call time, and the
 * methods reach Database.prototype non-enumerable, by descriptor.
 *
 ********************************************************************/

'use strict';

const crypto = require('crypto');
const { DbInputError } = require('../../shared.js');
const { isMissingTableError } = require('../../schema_probe.js');
const { pagedRowQuery } = require('../../query_sql/data_rows.js');
const { chainIndex } = require('../../../lib/chain_index.js');
const { filePartBlockCountSql, mergeFilePartCounts } = require('./file_part_block_counts.js');

async function readDecoderBlock(db, config, height){
    const dbName = db.decoderDb ? db.decoderDb[config.coin] : null;
    if(db.util.isNull(dbName) || !/^[A-Za-z0-9_$]+$/.test(dbName)) return null;
    // Treat a decoder replica without these tables as holding no such block.
    const rows = await db.doDecoderQuery(config, `SELECT
                    b.block_index, b.block_time AS timestamp,
                    block_hash.hash AS block_hash,
                    tx_hash.hash AS tx_hash,
                    UPPER(SUBSTRING_INDEX(t.data, '|', 1)) AS action,
                    t.data
                FROM \`${dbName}\`.blocks b
                LEFT JOIN \`${dbName}\`.index_transactions block_hash
                    ON (block_hash.id=b.block_hash_id)
                LEFT JOIN \`${dbName}\`.transactions t
                    ON (t.block_index=b.block_index AND t.data IS NOT NULL AND t.data != '')
                LEFT JOIN \`${dbName}\`.index_transactions tx_hash
                    ON (tx_hash.id=t.tx_hash_id)
                WHERE b.block_index=?
                ORDER BY t.tx_index ASC`, [height]).catch((err) => {
        if(!isMissingTableError(err)) throw err;
        return null;
    });
    if(!rows || !rows.length) return null;
    const first = rows[0];
    return {
        block_index: chainIndex(first.block_index),
        timestamp: chainIndex(first.timestamp),
        block_hash: typeof first.block_hash === 'string' ? first.block_hash : null,
        state: 'confirmed_indexing',
        indexer: await db.getPendingIndexerSummary(config),
        transactions: rows.filter(row => row.tx_hash != null).map(row => ({
            tx_hash: row.tx_hash,
            action: row.action || null,
            action_index: null,
            data: row.data == null ? null : String(row.data).slice(0, 4096)
        }))
    };
}

// The per-action-table count query for one page of blocks, as [query, args]. One
// UNION ALL over every action table rather than a query per table, so a page costs
// one round trip however many action families the protocol has. A module function
// rather than a method: Database.prototype carries the family's public readers and
// nothing else, so a cut made for length adds no name to it.
function blockActionCountSql(db, blockIndexes){
    let query = '';
    let args  = [];
    let placeholders = blockIndexes.map(() => '?').join(',');
    for(let table of db.actionTables){
        if(query != '')
            query += ' UNION ALL ';
        // full_node_verifications writes one row per validator pubkey sharing one
        // action_index (NODEPROOF fan-out), so COUNT(*) over-counts by validator
        // set size. Use COUNT(DISTINCT action_index) for this table only.
        const countExpr = (table === 'full_node_verifications')
            ? 'count(DISTINCT m.action_index)'
            : 'count(*)';
        query += `SELECT
                            '` + table + `' as action,
                            b1.block_index,
                            ` + countExpr + ` as count
                        FROM
                            ` + table + ` m
                            INNER JOIN actions            a1 ON (a1.action_index=m.action_index)
                            INNER JOIN transactions       t1 ON (t1.tx_index=a1.tx_index)
                            INNER JOIN blocks             b1 ON (b1.block_index=t1.block_index)
                        WHERE
                            b1.block_index IN (` + placeholders + `)
                        GROUP BY b1.block_index`;
        args.push(...blockIndexes);
    }
    return [query, args];
}

// Reads the per-action-type counts for the given blocks into blockMap: the action
// table UNION, then the LIST renames carried as format 5 list_metas rows, then the
// parts of multi-part FILEs, which live in file_parts rather than files. An indexer
// without a supplemental table counts without it rather than failing the page.
async function readBlockActionCounts(db, config, blockMap, blockIndexes){
    let [query2, blockArgs] = blockActionCountSql(db, blockIndexes);
    const actionRowsPromise = db.doQuery(config, query2, blockArgs);
    const renameRowsPromise = db.doQuery(config, `SELECT
                            b1.block_index,
                            count(*) as count
                        FROM
                            list_metas m
                            INNER JOIN actions      a1 ON (a1.action_index=m.action_index)
                            INNER JOIN transactions t1 ON (t1.tx_index=a1.tx_index)
                            INNER JOIN blocks       b1 ON (b1.block_index=t1.block_index)
                        WHERE
                            a1.action_format = 5
                            AND b1.block_index IN (` + blockIndexes.map(() => '?').join(',') + `)
                        GROUP BY b1.block_index`, blockIndexes).catch(e => {
        if(!isMissingTableError(e)) throw e;
        return [];
    });
    let [partQuery, partArgs] = filePartBlockCountSql(blockIndexes);
    const partRowsPromise = db.doQuery(config, partQuery, partArgs).catch(e => {
        if(!isMissingTableError(e)) throw e;
        return [];
    });
    const [results2, renameRows, partRows] = await Promise.all([
        actionRowsPromise, renameRowsPromise, partRowsPromise
    ]);
    if(results2 && results2.length){
        for(let row of results2){
            let bIdx = Number(row.block_index);
            if(blockMap[bIdx])
                blockMap[bIdx].actions[row.action] = row.count;
        }
    }
    if(renameRows && renameRows.length){
        for(let row of renameRows){
            let bIdx = Number(row.block_index);
            if(blockMap[bIdx])
                blockMap[bIdx].actions.lists = Number(blockMap[bIdx].actions.lists || 0) + Number(row.count);
        }
    }
    mergeFilePartCounts(blockMap, partRows || []);
}

// The height below which a block's counts may be cached, or null to cache nothing.
// Rows for the indexed tip can still be landing, so only a block with a later block
// indexed above it is final. The tip comes from the same probe that keys the result
// cache, whose token is the height optionally followed by ':' and the block's
// identity; a failed probe or an empty chain answers null.
function cacheableBelow(tip){
    const m   = (tip === null) ? null : /^([0-9]+)(?::|$)/.exec(String(tip));
    return m ? Number(m[1]) : null;
}

async function queryBlocksTotal(db, config, query, params){
    const rows = await db.doQuery(config, query, params && params.length ? params : undefined);
    return (rows && rows.length) ? Number(rows[0].total) : 0;
}

function blocksTotalFilter(query, params){
    return crypto.createHash('sha256')
        .update(query + '\u0000' + JSON.stringify(params, (k, v) => typeof v === 'bigint' ? v.toString() : v))
        .digest('hex');
}

// The block total changes only when the indexed tip changes. Keep one result per
// tip and coalesce simultaneous cold callers so a request burst pays one COUNT.
async function readBlocksTotal(db, config, query, params, generationPromise, coldTotalPromise){
    const generation = await generationPromise;
    if(generation === null)
        return coldTotalPromise || queryBlocksTotal(db, config, query, params);
    if(!db._blocksTotalCache) db._blocksTotalCache = new Map();
    if(!db._blocksTotalLoads) db._blocksTotalLoads = new Map();
    const filter = blocksTotalFilter(query, params);
    const key  = db.cacheKey(config.coin, 'blocks_total:' + generation + ':' + filter);
    const held = db.cacheGet(db._blocksTotalCache, key);
    if(held !== undefined) return held;
    const active = db._blocksTotalLoads.get(key);
    if(active) return active;
    const promise = coldTotalPromise || queryBlocksTotal(db, config, query, params);
    db._blocksTotalLoads.set(key, promise);
    try {
        const total = await promise;
        db.cacheSet(db._blocksTotalCache, key, total, 1000);
        return total;
    } finally {
        if(db._blocksTotalLoads.get(key) === promise)
            db._blocksTotalLoads.delete(key);
    }
}

// Turns the rows of a block-list page into the shape the feed serves, with each
// block's per-action-type counts folded in. A block with no actions keeps the empty
// `actions` object it was seeded with, so a quiet block still renders as a row.
//
// Counts come from _blockCountsCache where held, and only the blocks it misses go
// into the count queries. The keys are taken before any query runs, so a reorg
// generation bump during the read files the new entries under the retired
// generation, where nothing reads them. A failed read throws before any write.
async function attachBlockActionCounts(db, config, rows, generationPromise){
    let blockMap = {};
    let keys     = {};
    let misses   = [];
    for(let row of rows){
        blockMap[row.block_index] = { block_index: row.block_index, timestamp: row.block_time, actions: {} };
        keys[row.block_index] = db.cacheKey(config.coin, 'block_counts:' + row.block_index);
        const held = db.cacheGet(db._blockCountsCache, keys[row.block_index]);
        if(held === undefined) misses.push(row.block_index);
        else blockMap[row.block_index].actions = structuredClone(held);
    }
    if(misses.length){
        const below = cacheableBelow(await generationPromise);
        await readBlockActionCounts(db, config, blockMap, misses);
        if(below !== null){
            for(let bIdx of misses){
                if(Number(bIdx) < below)
                    db.cacheSet(db._blockCountsCache, keys[bIdx], structuredClone(blockMap[bIdx].actions), db._blockCountsCacheMax);
            }
        }
    }
    return rows.map(r => blockMap[r.block_index]);
}

class EntityBlockReaders {
    async getBlock(config){
        let data = null;
        let sql   = config.data.sql;
        // The search segment is bound against the BIGINT blocks.block_index, and
        // MariaDB coerces a non-numeric string to 0 rather than rejecting it, so
        // an unguarded /api/block/zzz would answer 200 with BLOCK 0's real
        // record - a wrong answer dressed as a right one, which nothing
        // downstream can detect. Refuse the id before it reaches the query.
        if(!this.util.isSafeIntegerParam(config.data.search))
            throw new DbInputError('Invalid block_index', 'INVALID_BLOCK_INDEX');
        let args  = [config.data.search];
        let query = `SELECT
                        b1.block_index,
                        b1.block_time as timestamp,
                        t1.hash as ledger_hash,
                        t2.hash as actions_hash,
                        t3.hash as contract_hash,
                        t4.hash as state_hash
                    FROM
                        blocks b1
                        LEFT  JOIN index_transactions t1 ON (t1.id=b1.ledger_hash_id)
                        LEFT  JOIN index_transactions t2 ON (t2.id=b1.actions_hash_id)
                        LEFT  JOIN index_transactions t3 ON (t3.id=b1.contract_hash_id)
                        LEFT  JOIN index_transactions t4 ON (t4.id=b1.state_hash_id)
                    WHERE ` + sql.where.data + `
                    LIMIT 1`;
        let results = await this.doQuery(config, query, args);
        if(results && results.length)
            data = results[0];
        else
            data = await readDecoderBlock(this, config, config.data.search);
        return [data];
    }

    async getBlocks(config){
        let sql     = config.data.sql;
        let offset  = config.data.offset;
        let data    = [];
        let query   = '';
        const totalArgs = [];
        const totalQuery = `SELECT
                    count(*) as total
                FROM
                    blocks b1
                WHERE ` + sql.where.data;
        // BIND THE PAGING PLACEHOLDER. getBlocks builds and runs its own queries rather than
        // returning [query, args] to the shared path, and that shared path is where every
        // other list method gets its offset args threaded in. Without them the `?` in
        // `AND b1.block_index < ?` reached MariaDB as literal text and the whole feed
        // answered 500 on a syntax error, on every coin and every network - page 1 included,
        // because the first page carries an offset clause too. getBlocks takes no
        // data-WHERE placeholder of its own (getQueryWhereSql excludes it from the type
        // branch and anchors on `b1.block_index IS NOT NULL`), so the offset args are the
        // complete set; the count query above needs none for the same reason.
        query = `SELECT
                    block_index,
                    block_time
                FROM
                    blocks b1
                WHERE
                    ` + sql.where.data + sql.where.offset + `
                ORDER BY block_index ` + sql.order + `
                LIMIT ` + sql.limit;
        let queryArgs;
        [query, queryArgs] = pagedRowQuery(config, query, []);
        // On cold start, begin COUNT before tip discovery so it overlaps the page
        // and tip reads. Later requests can check the tip-keyed cache first.
        const coldTotalPromise = this._tipMemo[config.coin]
            ? null
            : queryBlocksTotal(this, config, totalQuery, totalArgs);
        if(coldTotalPromise) coldTotalPromise.catch(() => {});
        const resultsPromise = this.doQuery(config, query, queryArgs.length ? queryArgs : undefined);
        const generationPromise = this.resultCacheGeneration(config);
        const totalPromise = readBlocksTotal(this, config, totalQuery, totalArgs, generationPromise, coldTotalPromise);
        totalPromise.catch(() => {});
        const results = await resultsPromise;
        const dataPromise = (results && results.length)
            ? attachBlockActionCounts(this, config, results, generationPromise)
            : Promise.resolve(data);
        const [pagedData, total] = await Promise.all([dataPromise, totalPromise]);
        if(results && results.length)
            data = pagedData;
        return [data, null, total];
    }
}

module.exports = EntityBlockReaders.prototype;
