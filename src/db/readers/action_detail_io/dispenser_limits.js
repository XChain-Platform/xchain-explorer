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
 * XChain Explorer - who a dispenser can sell to, and until when
 *
 * Settlement refuses a payment when the buyer or the payment address fails an
 * allow or block list of the token sold, the token paid or the dispenser. This
 * part answers, for a page of dispensers in a fixed number of statements,
 * whether the payment address passes and whether buyers can still be refused.
 *
 * Provides one prototype part composed by src/db/readers/action_detail_io.js.
 *
 ********************************************************************/

'use strict';

const gateRegistry = require('../../../consensus/gate_registry');

const DELAY_PROTOCOL_TIME_KEY =
    'dispenser_delay_protocol_time_activation.DISPENSER_DELAY_PROTOCOL_TIME_ACTIVATION';
const LIST_TYPE_TICK    = 1;
const LIST_TYPE_ADDRESS = 2;
const LIST_TYPE_UNION   = 3;
const PAID_STATUSES     = ['open', 'cancelling'];

const marks = (items) => items.map(() => '?').join(',');
const unique = (items) => [...new Set(items)];

function termsSql(count){
    return `SELECT
                d.action_index,
                d.expiration,
                d.allow_list,
                d.block_list,
                d.give_ownership,
                d.get_tick_id,
                d.get_address_id,
                COALESCE(a.source_id, t.source_id) AS source_id,
                g.tick_id AS give_token,
                g.allow_list AS give_allow_list,
                g.block_list AS give_block_list,
                g.owner_id AS give_owner_id,
                g.escrow_action_index AS give_escrow_index,
                p.tick_id AS get_token,
                p.allow_list AS get_allow_list,
                p.block_list AS get_block_list
            FROM
                dispensers d
                INNER JOIN actions      a ON (a.action_index=d.action_index)
                LEFT  JOIN transactions t ON (t.tx_index=a.tx_index)
                LEFT  JOIN tokens       g ON (g.tick_id=d.give_tick_id)
                LEFT  JOIN tokens       p ON (p.tick_id=d.get_tick_id)
            WHERE
                d.action_index IN (${new Array(count).fill('?').join(',')})`;
}

function editsSql(count){
    return `SELECT
                m.dispenser_action_index,
                m.expiration,
                m.allow_list,
                m.block_list,
                b.block_index,
                b.block_time
            FROM
                dispenser_edits m
                INNER JOIN actions        a ON (a.action_index=m.action_index)
                INNER JOIN blocks         b ON (b.block_index=a.block_index)
                INNER JOIN index_statuses s ON (s.id=m.status_id)
            WHERE
                m.dispenser_action_index IN (${new Array(count).fill('?').join(',')}) AND
                s.status='valid'
            ORDER BY m.action_index ASC`;
}

function lifecycleStatus(row){
    return String(row.current_status ?? row.state?.status ?? '');
}

function takesPayments(row){
    return String(row.status) === 'valid' && PAID_STATUSES.includes(lifecycleStatus(row));
}

// Two token records for one tick that disagree leave the answer open.
function foldTerms(rows){
    const terms = new Map();
    for(const row of (rows || [])){
        const key = String(row.action_index);
        const text = JSON.stringify(row, (k, v) => typeof v === 'bigint' ? v.toString() : v);
        const known = terms.get(key);
        if(!known) terms.set(key, { row, text, ambiguous: false });
        else if(known.text !== text) known.ambiguous = true;
    }
    return terms;
}

// Tells which list edits the activation delay has released, by the same clock
// the dispenser detail uses.
async function releasedEdits(db, config, edits){
    const pending = edits.filter((edit) => !db.util.isNull(edit.allow_list) || !db.util.isNull(edit.block_list));
    if(!pending.length) return new Set();
    const coinConfigs = await db.configInfo.getConfig();
    const resolved = await db.resolveCoinNetwork(config);
    let now = await db.getMaxBlockTime(config);
    let times = null;
    if(resolved){
        const tip = await db.getMaxBlockIndex(config);
        const byProtocol = gateRegistry.activeAt(DELAY_PROTOCOL_TIME_KEY, resolved.network, resolved.coin, tip, null);
        const indexes = byProtocol ? [tip, ...pending.map((edit) => edit.block_index)] : [tip];
        const protocolTimes = await db.getProtocolTimesForBlocks(config, indexes, resolved.network);
        if(protocolTimes.has(tip)) now = protocolTimes.get(tip);
        if(byProtocol) times = protocolTimes;
    }
    return new Set(pending.filter((edit) => {
        const start = times ? times.get(Number(edit.block_index)) : edit.block_time;
        return !db.util.isNull(start)
            && db.util.bcgt(now, db.util.bcadd(start, coinConfigs['DISPENSER_LIST_DELAY']));
    }));
}

// The dispenser's own lists now, and once every waiting edit has taken effect.
function ownTerms(db, term, edits, released){
    const now   = { allow: term.allow_list, block: term.block_list };
    const later = { ...now };
    let expiration = term.expiration;
    for(const edit of edits){
        if(!db.util.isNull(edit.expiration)) expiration = edit.expiration;
        for(const [name, value] of [['allow', edit.allow_list], ['block', edit.block_list]]){
            if(db.util.isNull(value)) continue;
            later[name] = value;
            if(released.has(edit)) now[name] = value;
        }
    }
    return { expiration, now, later };
}

const listIndex = (value) => Number(value) > 0 ? Number(value) : null;

// Every list that can refuse a payment to this dispenser, token lists first.
function listRules(term, own){
    const rules = [
        { by: 'get_tick',  allow: true,  list: term.get_allow_list },
        { by: 'get_tick',  allow: false, list: term.get_block_list },
        { by: 'give_tick', allow: true,  list: term.give_allow_list },
        { by: 'give_tick', allow: false, list: term.give_block_list },
        { by: 'dispenser', allow: true,  list: own.allow },
        { by: 'dispenser', allow: false, list: own.block }
    ];
    return rules.map((rule) => ({ ...rule, list: listIndex(rule.list) })).filter((rule) => rule.list !== null);
}

async function listTypes(db, config, indexes){
    const types = new Map();
    if(!indexes.length) return types;
    const rows = await db.doQuery(config, `SELECT
                        l.action_index,
                        l.type
                    FROM
                        lists l
                        INNER JOIN index_statuses s ON (s.id=l.status_id)
                    WHERE
                        l.action_index IN (${marks(indexes)}) AND
                        s.status='valid'`, indexes);
    for(const row of (rows || [])) types.set(Number(row.action_index), Number(row.type));
    return types;
}

// Resolves each union list to the heads of its member lists.
async function unionMembers(db, config, heads, headsOf){
    const members = new Map(heads.map((head) => [head, []]));
    if(!heads.length) return members;
    const rows = await db.doQuery(config, `SELECT l.action_index, l.item_id FROM list_items l
                    WHERE l.action_index IN (${marks(heads)})`, heads);
    const roots = unique((rows || []).map((row) => Number(row.item_id)));
    const memberHeads = await headsOf(roots);
    const types = await listTypes(db, config, roots);
    for(const row of (rows || [])){
        const root = Number(row.item_id);
        members.get(Number(row.action_index)).push({ head: memberHeads[String(root)], type: types.get(root) });
    }
    return members;
}

// Reads the current membership of a set of lists for the given address ids.
// A list maps to null when it cannot be read the way settlement reads it.
async function readLists(db, config, indexes, addressIds){
    const lists = new Map();
    if(!indexes.length) return lists;
    const followsEdits = await db.isListEditResolutionActiveAtTip(config);
    const headsOf = async (items) => followsEdits
        ? db.getListHeadIndexes(config, items)
        : Object.fromEntries(items.map((item) => [String(item), item]));
    const heads = await headsOf(indexes);
    const types = await listTypes(db, config, indexes);
    const unionHeads = unique(indexes.filter((index) => types.get(index) === LIST_TYPE_UNION)
        .map((index) => heads[String(index)]));
    const members = await unionMembers(db, config, unionHeads, headsOf);
    const parts = new Map(indexes.map((index) => {
        const head = heads[String(index)];
        if(!types.has(index)) return [index, []];
        return [index, types.get(index) === LIST_TYPE_UNION ? members.get(head) : [{ head, type: types.get(index) }]];
    }));
    const leaves = unique([...parts.values()].flat().map((part) => part.head));
    const addressLeaves = unique([...parts.values()].flat()
        .filter((part) => part.type === LIST_TYPE_ADDRESS).map((part) => part.head));
    const filled = new Set();
    const named = new Set();
    if(leaves.length){
        const rows = await db.doQuery(config, `SELECT DISTINCT l.action_index FROM list_items l
                        WHERE l.action_index IN (${marks(leaves)})`, leaves);
        for(const row of (rows || [])) filled.add(Number(row.action_index));
    }
    if(addressLeaves.length && addressIds.length){
        const rows = await db.doQuery(config, `SELECT l.action_index, l.item_id AS address_id FROM list_items l
                        WHERE l.action_index IN (${marks(addressLeaves)})
                            AND l.item_id IN (${marks(addressIds)})`, [...addressLeaves, ...addressIds]);
        for(const row of (rows || [])) named.add(row.action_index + ':' + row.address_id);
    }
    for(const [index, list] of parts){
        const readable = list.every((part) => [LIST_TYPE_TICK, LIST_TYPE_ADDRESS].includes(part.type));
        lists.set(index, readable ? {
            limits: list.some((part) => filled.has(part.head)),
            has: (id) => list.some((part) => part.type === LIST_TYPE_ADDRESS && named.has(part.head + ':' + id))
        } : null);
    }
    return lists;
}

// The first rule the payment address fails, or null when it passes them all.
function refusal(rules, lists, addressId){
    for(const rule of rules){
        const list = lists.get(rule.list);
        if(list.limits && list.has(addressId) !== rule.allow) return rule.by;
    }
    return null;
}

// What settlement would answer, or null when it cannot be known.
function paymentLimits(db, entry, lists, checkOwnership){
    const { term, ambiguous, now, later } = entry;
    if(ambiguous || db.util.isNull(term.give_token) || db.util.isNull(term.get_address_id)) return null;
    if(!db.util.isNull(term.get_tick_id) && db.util.isNull(term.get_token)) return null;
    if([...now, ...later].some((rule) => !lists.get(rule.list))) return null;
    const held = !checkOwnership || Number(term.give_ownership) !== 1
        || (String(term.give_escrow_index) === String(term.action_index)
            && String(term.give_owner_id) === String(term.source_id));
    const blocked = held ? refusal(now, lists, term.get_address_id) : 'ownership';
    const next    = held ? refusal(later, lists, term.get_address_id) : 'ownership';
    const buyers  = [...now, ...later].filter((rule) => lists.get(rule.list).limits).map((rule) => rule.by);
    return {
        blocked_by: blocked && next ? blocked : null,
        changing:   Boolean(blocked) !== Boolean(next),
        buyers:     unique(buyers)
    };
}

class DispenserLimitReaders {
    /**
     * The expiration in force and the payment limits of a page of dispensers.
     *
     * @param   {Object} config request config (carries the coin/pool)
     * @param   {Array}  rows   dispenser rows with their lifecycle resolved
     * @returns {Object} map keyed by String(action_index) ->
     *                   { expiration, limits }, holding only the dispensers that
     *                   take payments; limits is null when they cannot be known
     */
    async getDispenserLimitsBatch(config, rows){
        const result = {};
        const indexes = unique((rows || []).filter(takesPayments).map((row) => String(row.action_index)));
        if(!indexes.length) return result;
        const terms = foldTerms(await this.doQuery(config, termsSql(indexes.length), indexes));
        const edits = (await this.doQuery(config, editsSql(indexes.length), indexes)) || [];
        const released = await releasedEdits(this, config, edits);
        const resolved = await this.resolveCoinNetwork(config);
        const checkOwnership = [...terms.values()].some(({ row }) => Number(row.give_ownership) === 1)
            && resolved && gateRegistry.activeAt(
            'ownership_escrow_holder_activation.OWNERSHIP_ESCROW_HOLDER_ACTIVATION',
            resolved.network, resolved.coin, await this.getMaxBlockIndex(config), null);
        const entries = new Map();
        for(const [key, { row: term, ambiguous }] of terms){
            const own = ownTerms(this, term,
                edits.filter((edit) => String(edit.dispenser_action_index) === key), released);
            result[key] = { expiration: own.expiration ?? null, limits: null };
            entries.set(key, { term, ambiguous, now: listRules(term, own.now), later: listRules(term, own.later) });
        }
        const all = [...entries.values()];
        const lists = await readLists(this, config,
            unique(all.flatMap((entry) => [...entry.now, ...entry.later]).map((rule) => rule.list)),
            unique(all.map((entry) => entry.term.get_address_id).filter((id) => !this.util.isNull(id)).map(Number)));
        for(const [key, entry] of entries) result[key].limits = paymentLimits(this, entry, lists, checkOwnership);
        return result;
    }
}

module.exports = DispenserLimitReaders.prototype;
