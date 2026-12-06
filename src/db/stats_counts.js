/*********************************************************************
 *
 * Copyright © 2025-2026 Dankest, LLC
 * Based on XChain Platform by Dankest, LLC - https://dankest.llc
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
 * XChain Explorer - bounded reads of indexer-maintained stats counters
 *
 * Readiness is decided by stats_read_model before these functions run.
 * Every read here is one statement against a stats_counts index. Missing
 * buckets remain absent so callers can distinguish unknown from zero.
 *
 ********************************************************************/

'use strict';

async function readStatsCounts(db, config, { scopes = [], pairs = [], ranges = [] }){
    const clauses = [];
    const args = [];

    if(scopes.length){
        clauses.push(`scope IN (${scopes.map(() => '?').join(',')})`);
        args.push(...scopes.map(String));
    }
    for(const pair of pairs){
        clauses.push('(scope=? AND bucket=?)');
        args.push(String(pair.scope), String(pair.bucket));
    }
    for(const range of ranges){
        clauses.push('(scope=? AND bucket >= ?)');
        args.push(String(range.scope), String(range.from));
    }

    const values = {};
    const lastIndex = {};
    if(clauses.length === 0) return { values, lastIndex };

    const rows = await db.doQuery(config,
        'SELECT scope, bucket, value, last_index FROM stats_counts WHERE ' + clauses.join(' OR '), args);
    for(const row of rows || []){
        const scope = String(row.scope);
        const bucket = String(row.bucket);
        if(!values[scope]) values[scope] = {};
        if(!lastIndex[scope]) lastIndex[scope] = {};
        values[scope][bucket] = String(row.value);
        lastIndex[scope][bucket] = String(row.last_index);
    }
    return { values, lastIndex };
}

async function readTopCounts(db, config, { scope, limit, ties = 'bucket', from = null }){
    if(ties !== 'bucket' && ties !== 'last_index')
        throw new Error('readTopCounts ties must be bucket or last_index');
    const args = [String(scope)];
    let floor = '';
    if(from !== null){
        floor = ' AND value >= ?';
        args.push(String(from));
    }
    args.push(Number(limit));
    return await db.doQuery(config,
        `SELECT bucket, value, last_index FROM stats_counts WHERE scope=?${floor} ` +
        `ORDER BY value DESC, ${ties} DESC LIMIT ?`, args) || [];
}

module.exports = { readStatsCounts, readTopCounts };
