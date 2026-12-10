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
 * XChain Explorer - action detail query batching
 *
 * Emission provenance for a set of actions, the batched getActionData fetch,
 * and the compact summary projection every action list renders.
 *
 * One part of src/db/readers/action_detail_io.js (the entry composes it through
 * composeReaderParts). Authored as a class body whose prototype is exported,
 * like every other family under src/db/: `this` is the Database instance at
 * call time, and the methods reach Database.prototype non-enumerable, by
 * descriptor.
 *
 ********************************************************************/

'use strict';

const v8 = require('node:v8');
const { isDeepStrictEqual } = require('node:util');

// Combine identical per-action SELECTs into one statement while preserving the
// exact row set each caller would have received. The wrapper key is removed
// before rows return to the existing action-detail pipeline.
function unionBatchSql(query, calls){
    const sql = String(query).replace(/;\s*$/, '');
    return calls.map((call) =>
        'SELECT ? AS _action_batch_key, q.* FROM (' + sql + ') q'
    ).join('\nUNION ALL\n');
}

function unionBatchArgs(calls){
    const args = [];
    for(const call of calls) args.push(call.key, ...(call.args || []));
    return args;
}

// Find SQL words at the outer statement level. Handler queries contain nested
// SELECTs, so a plain ORDER BY search can mistake a correlated subquery's sort
// for the result order that batching must preserve.
function topLevelWords(sql){
    const words = [];
    let depth = 0;
    let quote = null;
    for(let i = 0; i < sql.length; i++){
        const ch = sql[i];
        if(quote){
            if(ch === quote){
                if(sql[i + 1] === quote) i++;
                else quote = null;
            } else if(ch === '\\') i++;
            continue;
        }
        if(ch === "'" || ch === '"' || ch === '`') { quote = ch; continue; }
        if(ch === '-' && sql[i + 1] === '-'){
            while(i + 1 < sql.length && sql[i + 1] !== '\n') i++;
            continue;
        }
        if(ch === '#'){
            while(i + 1 < sql.length && sql[i + 1] !== '\n') i++;
            continue;
        }
        if(ch === '/' && sql[i + 1] === '*'){
            i += 2;
            while(i + 1 < sql.length && !(sql[i] === '*' && sql[i + 1] === '/')) i++;
            i++;
            continue;
        }
        if(ch === '(') { depth++; continue; }
        if(ch === ')') { depth = Math.max(0, depth - 1); continue; }
        if(depth !== 0 || !/[A-Za-z_]/.test(ch)) continue;
        const start = i;
        while(i + 1 < sql.length && /[A-Za-z0-9_]/.test(sql[i + 1])) i++;
        words.push({ word: sql.slice(start, i + 1).toUpperCase(), start, end: i + 1 });
    }
    return words;
}

function topLevelClause(sql, first, second){
    const words = topLevelWords(sql);
    for(let i = 0; i < words.length; i++){
        if(words[i].word === first && (!second || (words[i + 1] && words[i + 1].word === second)))
            return { start: words[i].start, end: second ? words[i + 1].end : words[i].end };
    }
    return null;
}

function replacePlaceholders(sql, replacements){
    let out = '';
    let quote = null;
    let at = 0;
    for(let i = 0; i < sql.length; i++){
        const ch = sql[i];
        if(quote){
            out += ch;
            if(ch === quote){
                if(sql[i + 1] === quote) out += sql[++i];
                else quote = null;
            } else if(ch === '\\' && i + 1 < sql.length) out += sql[++i];
            continue;
        }
        if(ch === "'" || ch === '"' || ch === '`') { quote = ch; out += ch; continue; }
        if(ch === '-' && sql[i + 1] === '-'){
            const start = i;
            while(i + 1 < sql.length && sql[i + 1] !== '\n') i++;
            out += sql.slice(start, i + 1);
            continue;
        }
        if(ch === '#'){
            const start = i;
            while(i + 1 < sql.length && sql[i + 1] !== '\n') i++;
            out += sql.slice(start, i + 1);
            continue;
        }
        if(ch === '/' && sql[i + 1] === '*'){
            const start = i;
            i += 2;
            while(i + 1 < sql.length && !(sql[i] === '*' && sql[i + 1] === '/')) i++;
            i++;
            out += sql.slice(start, i + 1);
            continue;
        }
        if(ch === '?'){
            if(at >= replacements.length) return null;
            out += replacements[at++];
        } else out += ch;
    }
    return (at === replacements.length) ? out : null;
}

function trailingSingleLimit(sql){
    const limit = topLevelClause(sql, 'LIMIT');
    return limit && /^LIMIT\s+1\s*$/i.test(sql.slice(limit.start)) ? limit : null;
}

function projectBatchKey(sql, expression, alias){
    return sql.replace(/^(\s*SELECT(?:\s+STRAIGHT_JOIN)?(?:\s+DISTINCT)?)\s+/i,
        '$1 ' + expression + ' AS ' + alias + ', ');
}

function orderByBatchKey(sql, alias){
    const order = topLevelClause(sql, 'ORDER', 'BY');
    if(!order) return sql;
    return sql.slice(0, order.end) + ' ' + alias + ', ' + sql.slice(order.end).trimStart();
}

// Ordered statements cannot be put inside unionBatchSql: MariaDB may discard
// an ORDER BY inside a derived table. Instead, join one keyed argument row per
// caller directly into the original SELECT and keep the ordering at top level.
function orderedBatchPlan(query, calls){
    let sql = String(query).replace(/;\s*$/, '');
    if(!topLevelClause(sql, 'ORDER', 'BY')) return null;
    const singleLimit = !!trailingSingleLimit(sql);
    if(/\b(?:GROUP\s+BY|HAVING|UNION)\b/i.test(sql)) return null;
    if(/\bLIMIT\b/i.test(sql) && !singleLimit) return null;
    if(!calls.length || calls.some((call) => !Array.isArray(call.args))) return null;
    const width = calls[0].args.length;
    if(!width || calls.some((call) => call.args.length !== width)) return null;
    const replacements = Array.from({ length: width }, (_, i) => '_action_batch_args._arg' + (i + 1));
    sql = replacePlaceholders(sql, replacements);
    if(sql === null) return null;
    const limit = trailingSingleLimit(sql);
    if(limit) sql = sql.slice(0, limit.start).trimEnd();
    if(!topLevelClause(sql, 'FROM')) return null;
    const projected = projectBatchKey(sql, '_action_batch_args._action_batch_key', '_action_batch_key');
    if(projected === sql) return null;
    sql = projected;
    const projectedFrom = topLevelClause(sql, 'FROM');
    const rows = calls.map((call, rowIndex) => {
        const fields = ['?'].concat(call.args.map(() => '?'));
        if(rowIndex === 0){
            fields[0] += ' AS _action_batch_key';
            for(let i = 1; i < fields.length; i++) fields[i] += ' AS _arg' + i;
        }
        return 'SELECT ' + fields.join(', ');
    }).join('\nUNION ALL\n');
    const argsTable = '(' + rows + ') _action_batch_args CROSS JOIN ';
    sql = sql.slice(0, projectedFrom.end) + ' ' + argsTable + sql.slice(projectedFrom.end);
    sql = orderByBatchKey(sql, '_action_batch_key');
    const args = [];
    for(const call of calls) args.push(call.key, ...call.args);
    return { sql, args, keyed: true, singleLimit: !!limit };
}

// Calls queued under one SQL string may still repeat the same argument tuple.
// Keep one representative for each tuple and fan a clone of its result back to
// every waiter, so repeated zero-argument tip reads cost one statement too.
function coalesceEquivalentCalls(calls){
    const tracked = calls.map((call) => {
        let settled = false;
        return {
            ...call,
            resolve: (value) => {
                if(settled) return;
                settled = true;
                call.resolve(value);
            },
            reject: (error) => {
                if(settled) return;
                settled = true;
                call.reject(error);
            }
        };
    });
    const groups = [];
    for(const call of tracked){
        let group = groups.find((candidate) => isDeepStrictEqual(candidate[0].args, call.args));
        if(group) group.push(call);
        else groups.push([call]);
    }
    return groups.map((group) => {
        if(group.length === 1) return group[0];
        return {
            ...group[0],
            resolve: (value) => {
                for(const call of group) call.resolve(v8.deserialize(v8.serialize(value)));
            },
            reject: (error) => {
                for(const call of group) call.reject(error);
            }
        };
    });
}

// Turn the common one-key reader shape into one IN read. Adding the matched
// key to the projection lets the existing callers receive only their own rows.
function inBatchPlan(query, calls){
    if(calls.some((call) => !Array.isArray(call.args) || call.args.length !== 1)) return null;
    const sql = String(query).replace(/;\s*$/, '');
    if((sql.match(/\?/g) || []).length !== 1) return null;
    // Grouped, compound, or variable-limit reads need their original query
    // boundary. A trailing LIMIT 1 is removed after the unique action key widens.
    const singleLimit = !!trailingSingleLimit(sql);
    if(/\b(?:GROUP\s+BY|HAVING|UNION)\b/i.test(sql)) return null;
    if(/\bLIMIT\b/i.test(sql) && !singleLimit) return null;
    const matches = [...sql.matchAll(/\b([A-Za-z][A-Za-z0-9_]*(?:\.[A-Za-z][A-Za-z0-9_]*)?)\s*=\s*\?/g)];
    if(matches.length !== 1) return null;
    const column = matches[0][1];
    const holes = calls.map(() => '?').join(',');
    let batched = sql.replace(matches[0][0], column + ' IN (' + holes + ')');
    const batchedLimit = trailingSingleLimit(batched);
    if(batchedLimit) batched = batched.slice(0, batchedLimit.start).trimEnd();
    const projected = projectBatchKey(batched, column, '_action_batch_index');
    if(projected === batched) return null;
    return {
        sql: orderByBatchKey(projected, '_action_batch_index'),
        args: calls.map((call) => call.args[0]),
        singleLimit
    };
}

async function flushInBatch(db, config, plan, calls){
    const rows = await db.doQuery(config, plan.sql, plan.args);
    if(!rows){
        for(const call of calls) call.resolve(rows);
        return;
    }
    const grouped = new Map();
    for(const row of rows){
        const key = String(row._action_batch_index);
        delete row._action_batch_index;
        if(!grouped.has(key)) grouped.set(key, []);
        grouped.get(key).push(row);
    }
    for(const call of calls){
        let result = grouped.get(String(call.args[0])) || [];
        if(plan.singleLimit) result = result.slice(0, 1);
        call.resolve(v8.deserialize(v8.serialize(result)));
    }
}

async function flushKeyedBatch(db, config, plan, calls){
    const rows = await db.doQuery(config, plan.sql, plan.args);
    if(!rows){
        for(const call of calls) call.resolve(rows);
        return;
    }
    const grouped = new Map(calls.map((call) => [call.key, []]));
    for(const row of rows){
        const key = Number(row._action_batch_key);
        delete row._action_batch_key;
        if(grouped.has(key) && (!plan.singleLimit || grouped.get(key).length === 0))
            grouped.get(key).push(row);
    }
    for(const call of calls) call.resolve(grouped.get(call.key));
}

async function flushQueryBatch(db, config, query, calls){
    const distinctCalls = coalesceEquivalentCalls(calls);
    try {
        if(distinctCalls.length === 1){
            distinctCalls[0].resolve(await db.doQuery(config, query, distinctCalls[0].args));
            return;
        }
        const plan = inBatchPlan(query, distinctCalls) || orderedBatchPlan(query, distinctCalls);
        if(plan){
            if(plan.keyed) await flushKeyedBatch(db, config, plan, distinctCalls);
            else await flushInBatch(db, config, plan, distinctCalls);
            return;
        }
        // Never place a top-level ORDER BY inside a derived table. If an unusual
        // ordered SELECT cannot take the keyed rewrite, retain its exact query.
        if(topLevelClause(String(query), 'ORDER', 'BY')){
            await Promise.all(distinctCalls.map(async (call) => call.resolve(await db.doQuery(config, query, call.args))));
            return;
        }
        const rows = await db.doQuery(config, unionBatchSql(query, distinctCalls), unionBatchArgs(distinctCalls));
        if(!rows){
            for(const call of distinctCalls) call.resolve(rows);
            return;
        }
        const grouped = new Map(distinctCalls.map((call) => [call.key, []]));
        for(const row of rows){
            const key = Number(row._action_batch_key);
            delete row._action_batch_key;
            if(grouped.has(key)) grouped.get(key).push(row);
        }
        for(const call of distinctCalls) call.resolve(grouped.get(call.key));
    } catch(error){
        for(const call of distinctCalls) call.reject(error);
    }
}

function queryScheduler(limit){
    let active = 0;
    const queued = [];
    const advance = () => {
        while(active < limit && queued.length){
            const task = queued.shift();
            active++;
            task().finally(() => { active--; advance(); });
        }
    };
    return (task) => { queued.push(task); advance(); };
}

function bulkActionReader(db, config, concurrency, taskCount){
    const reader = Object.create(db);
    const pending = new Map();
    const schedule = queryScheduler(concurrency);
    let activeTasks = taskCount;
    let waitingTasks = 0;
    let checkQueued = false;
    let nextKey = 1;
    const checkPending = () => {
        checkQueued = false;
        if(!pending.size || waitingTasks < activeTasks) return;
        const batches = [...pending.entries()];
        pending.clear();
        for(const [query, calls] of batches)
            schedule(() => flushQueryBatch(db, config, query, calls));
    };
    const queueCheck = () => {
        if(checkQueued) return;
        checkQueued = true;
        queueMicrotask(checkPending);
    };
    reader.finishAction = function(){
        activeTasks--;
        queueCheck();
    };
    reader.doQuery = function(c, query, args){
        return new Promise((resolve, reject) => {
            let calls = pending.get(query);
            if(!calls){
                calls = [];
                pending.set(query, calls);
            }
            waitingTasks++;
            const settle = (fn) => (value) => {
                waitingTasks--;
                fn(value);
                queueCheck();
            };
            calls.push({ key: nextKey++, args, resolve: settle(resolve), reject: settle(reject) });
            queueCheck();
        });
    };
    return reader;
}

module.exports = { bulkActionReader };
