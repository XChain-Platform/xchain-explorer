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
 * XChain Explorer - running a list query and binding its arguments
 *
 * One part of src/db/query_sql.js: the step between the SQL getQuery built and
 * the rows getData shapes. It assembles the bind arguments in the strict
 * left-to-right order the placeholders appear in (data-WHERE args, then the
 * offset args, then the API OFFSET), runs the row query, and runs the count
 * query on the base args alone, or on the args a reader paired with it.
 *
 * Plain functions, not a class body: they take the Database as `db` for
 * doQuery and this.util, and nothing here reaches Database.prototype.
 *
 ********************************************************************/

'use strict';

const { countTotal } = require('./data_totals.js');
const { resolveActionSource, laneStatement } = require('./where_source_lanes.js');  // the indexed lane's address id and form, decided at run time
const { idsFirstRows } = require('./page_ids.js');

// Align the data-WHERE bind args with their placeholders. getQueryWhereSql only
// adds a data-WHERE placeholder when a TYPE (address/token/block/...) is set, so a
// pure list-all request (no QUERY and no TYPE) has none. Many action methods still
// seed args=[config.data.search] (= [undefined] here); that phantom prepends to the
// offset args, shifting `m.action_index < ?` to bind NULL and returning zero rows.
// Drop the phantom for pure list-all so only the offset args remain. Typed requests
// (search and/or a resource type present) keep the method's args, or the
// single-search fallback.
//
// The phantom is dropped by VALUE, not by discarding the whole array: a method can
// add a placeholder of its own that has nothing to do with search or type, and
// discarding its args left that placeholder unbound. getCrossChainMatches appends
// `AND m.network = ?` on every request, so a bare
// GET /{COIN}/api/cross_chain_matches answered 500 "Parameter at position 1 is not
// set" on any install with the mandatory checkpoint schema actually configured.
// On the list-all path the seeded search is null/undefined by construction, so
// filtering nulls removes exactly the phantom and nothing a method meant to bind.
//
// A data-WHERE that declared its own binds (the indexed source lane, which
// takes the resolved address id twice in place of the address once) is bound
// with exactly those, whatever the method seeded.
function listQueryArgs(db, config, args){
    let baseArgs;
    let where   = config.data.sql && config.data.sql.where;
    if(where && Array.isArray(where.dataArgs))
        return [...where.dataArgs];
    let listAll = !config.data.search && !config.data.type;
    if(Array.isArray(args))
        baseArgs = listAll ? args.filter(a => !db.util.isNull(a)) : args;
    else if(listAll)
        baseArgs = [];
    else if(args && typeof args === 'object')
        baseArgs = args;
    else
        baseArgs = db.util.isNull(config.data.search) ? [] : [config.data.search];
    return baseArgs;
}

function positionalOffset(config){
    const sql = config.data.sql;
    if(config.type == 'api') return Number(sql.apiOffset) || 0;
    if(config.type == 'explorer' && sql.sliceWindowed) return Number(sql.sliceOffset) || 0;
    return 0;
}

// Runs the row query and, when the method built one, the count query. Returns
// the [data, total] pair getData carries on to its post-passes. Both statements
// take the form the resolved address lane chose before they bind, so the count
// is cached under the text it actually ran. A reader's page plan (page_ids.js)
// picks the rows by id first, with the row query's own bind arguments.
async function runListQuery(db, config, query, args, count, page){
    await resolveActionSource(db, config);
    query = laneStatement(config, query);
    let idsSql = page ? laneStatement(config, page.ids) : null;
    count = Array.isArray(count) ? [laneStatement(config, count[0]), count[1]] : laneStatement(config, count);
    let baseArgs   = listQueryArgs(db, config, args);
    let queryArgs  = [...baseArgs];
    let offsetArgs = config.data.sql.where.offsetArgs;
    if(offsetArgs && offsetArgs.length)
        queryArgs.push(...offsetArgs);
    // Apply positional paging after the bounded LIMIT for either transport.
    const pageOffset = positionalOffset(config);
    if(pageOffset > 0){
        query += ' OFFSET ?';
        idsSql = idsSql && idsSql + ' OFFSET ?';
        queryArgs.push(pageOffset);
    }
    let dataPromise = Promise.resolve([]);
    if(idsSql)
        dataPromise = idsFirstRows(db, config, page, idsSql, query, queryArgs);
    else if(query!='')
        dataPromise = db.doQuery(config, query, queryArgs);
    // Count query uses only base args (no offset/limit placeholders). A reader
    // whose count drops placeholders the row query carries returns it as a
    // [sql, args] pair; those args take the same list-all null filter. See
    // data_totals.js for which totals are pruned and cached per tip.
    let totalPromise = Promise.resolve(null);
    if(count){
        let [countSql, countArgs] = Array.isArray(count)
            ? [count[0], listQueryArgs(db, config, count[1])]
            : [count, baseArgs];
        totalPromise = countTotal(db, config, countSql, countArgs);
    }
    return Promise.all([dataPromise, totalPromise]);
}

// For a reader that runs its own row query: append the page's cursor binds and,
// for a positional page, the OFFSET, as runListQuery does for every returned query.
function pagedRowQuery(config, query, args){
    let sql       = config.data.sql;
    let queryArgs = [...(args || [])];
    if(sql.where.offsetArgs && sql.where.offsetArgs.length)
        queryArgs.push(...sql.where.offsetArgs);
    const pageOffset = positionalOffset(config);
    if(pageOffset > 0){
        query += ' OFFSET ?';
        queryArgs.push(pageOffset);
    }
    return [query, queryArgs];
}

module.exports = { listQueryArgs, runListQuery, pagedRowQuery };
