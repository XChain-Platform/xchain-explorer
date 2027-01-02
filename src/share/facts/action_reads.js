/*********************************************************************
 *
 * Copyright © 2025–2027 Dankest, LLC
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
 *
 * XChain Explorer - the database reads behind the card of an action
 *
 * An action costs two reads after its own identity at most: the statement of
 * its type the action page also runs, or the sums over its parts, and for a
 * few types one more. The parts are counted and summed in the database, so a
 * send to thousands of addresses costs what a send to one address costs.
 *
 ********************************************************************/

'use strict';

const actionDetail = require('../../action-detail');
const contractsSql = require('../../db/action_detail/contracts_sql.js');
const governanceSql = require('../../db/action_detail/governance_sql.js');
const bridgeSql = require('../../db/action_detail/xbridge_sql.js');
const { partsSql, MEMBERS_SQL, PART_TABLES } = require('../../db/share_sql/action.js');
const { isMissingTableError } = require('../../db/schema_probe.js');
const { isEmittableAction, optionalTransactionQueries } = require('../../db/readers/txless_actions.js');
const { readFilePartDetail } = require('../../db/readers/entities/files_multipart.js');
const { isBlank, plain } = require('./parts.js');

// Types whose own table carries no verdict, because the protocol writes them itself.
const WITHOUT_VERDICT = new Set(['NODEPROOF', 'ROLLCALL', 'CROSS_SETTLE', 'XEXEC', 'BET_EXPIRE', 'XPOLICY', 'LIST_SHARE']);
const REFUSED_RE = /^(invalid|reverted|failed|error|rejected|refused|retracted|out_of)/i;

async function firstRow(db, config, query, args){
    const rows = await db.doQuery(config, query, args);
    return rows && rows.length ? rows[0] : null;
}

async function readParts(db, config, identity){
    const legs = await firstRow(db, config, partsSql(identity.action), [identity.action_index]);
    if(!legs) return {};
    return {
        legs,
        memo: legs.memo,
        list_action_index: legs.extra_id,
        status: Number(legs.valid_legs) > 0 ? 'valid' : legs.any_status
    };
}

/** A bridge leg sent from here has its own record; one that arrived has the settlement's. */
async function readBridge(db, config, identity){
    const arrived = [2, 5].includes(Number(identity.action_format));
    try {
        return await firstRow(db, config, arrived ? bridgeSql.XBRIDGE_SETTLEMENT : bridgeSql.XBRIDGE_RECORD,
            [identity.action_index]) || {};
    } catch(error){
        if(!isMissingTableError(error)) throw error;
        return {};
    }
}

/** The statement the action page runs first for this type, or null. */
async function pageQuery(db, config, identity){
    const type = identity.action;
    const index = identity.action_index;
    if(type === 'DEPLOY') return Number(identity.action_format) === 4
        ? contractsSql.DEPLOY_CHUNK_DETAIL : contractsSql.DEPLOY_CONTRACT_DETAIL;
    const handler = actionDetail.getHandler(type);
    if(!handler.queries) return null;
    const built = await handler.queries({ db, config, action_index: index, type, util: db.util, compact: true });
    return (isEmittableAction(type) ? optionalTransactionQueries(built) : built).query || null;
}

/** The one further read a few types need to be told honestly. */
async function readRest(db, config, identity, detail){
    const index = identity.action_index;
    if(identity.action === 'BATCH' && !isBlank(identity.tx_index))
        return { members: await db.doQuery(config, MEMBERS_SQL, [identity.tx_index, index]) || [] };
    if(identity.action === 'VOTE' && isBlank(detail.status) && Number(identity.action_format) === 1)
        return firstRow(db, config, governanceSql.VOTE_BALLOT_STATUS, [index]);
    if(identity.action === 'FILE' && Number(identity.action_format) === 2 && isBlank(detail.status)){
        const part = await readFilePartDetail(db, config, index);
        return part && { status: part.status };
    }
    if(identity.action === 'DEPLOY' && !Object.keys(detail).length)
        return firstRow(db, config, contractsSql.DEPLOY_CONSTRUCTOR_VERDICT, [index]);
    return null;
}

/**
 * Read what an action did, given its type, format, index and transaction.
 *
 * @param {object} db       the explorer's database readers
 * @param {object} config   the request config, { coin, data }
 * @param {object} identity action, action_format, action_index, source, tx_index, block_index, timestamp
 * @returns {Promise<object>} the identity with the fields of its type
 */
async function readDetail(db, config, identity){
    if(PART_TABLES[identity.action])
        return { ...identity, ...await readParts(db, config, identity) };
    if(identity.action === 'XBRIDGE')
        return { ...identity, ...await readBridge(db, config, identity), ...placeOf(identity) };
    const query = await pageQuery(db, config, identity);
    const detail = query
        ? await firstRow(db, config, db.compactActionQuery(query), [identity.action_index]) || {} : {};
    const rest = await readRest(db, config, identity, detail) || {};
    return { ...identity, ...detail, ...rest, ...placeOf(identity) };
}

// Contract calls that failed, in words.
const FAILURES = { reverted: 'the contract refused it', failed: 'the contract call failed',
    out_of_gas: 'it ran out of resources', out_of_resource: 'it ran out of resources' };

/** Turn the indexer's reason into words: "TICK (unknown)" becomes "tick: unknown". */
function reasonWords(text){
    if(/^invalid$/i.test(text)) return '';
    const reason = FAILURES[text.split(':')[0].toLowerCase()] || text.replace(/^invalid:\s*/i, '');
    return plain(reason
        .replace(/^([A-Z][A-Z0-9_]*) \((.+)\)$/, (all, field, detail) => `${field.toLowerCase()}: ${detail}`)
        .replace(/\b[A-Z][A-Z0-9]*(?:_[A-Z0-9]+)+\b/g, (field) => field.toLowerCase())
        .replace(/\b(?:SOURCE|DESTINATION|COIN|TICK|AMOUNT)\b/g, (field) => field.toLowerCase())
        .replace(/_/g, ' '), 100);
}

// Two tables carry a block_index of their own, so the action's own place always wins.
function placeOf(identity){
    return { action: identity.action, action_index: identity.action_index,
        block_index: identity.block_index, timestamp: identity.timestamp };
}

/**
 * Judge an action: valid, not valid with a reason, or not known.
 *
 * @returns {{status: string|null, reason: string, known: boolean, open: boolean}}
 */
function verdict(info){
    // A contract sent in parts is judged by the action that put the parts together.
    const own = plain(isBlank(info.assembly_status) ? info.status : info.assembly_status, 160);
    const text = REFUSED_RE.test(info.validation_status || '') && !REFUSED_RE.test(own) ? plain(info.validation_status, 160) : own;
    if(REFUSED_RE.test(text)){
        return { status: 'Not valid', reason: reasonWords(text), known: true, open: false };
    }
    const revoked = info.action === 'DELEGATE' && !isBlank(info.revoked_pubkey);
    const byProtocol = isBlank(info.source) || isBlank(info.tx_index) || WITHOUT_VERDICT.has(info.action);
    return { status: null, reason: '', known: !!text || revoked || byProtocol, open: /^pending/i.test(text) };
}

module.exports = { readDetail, verdict, firstRow, partsSql, MEMBERS_SQL, PART_TABLES, WITHOUT_VERDICT };
