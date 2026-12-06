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
 * Detail handlers for the governance and betting actions: VOTE (poll / ballot /
 * delegation), BET (feed / place / cancel / resolve) and the system BET_EXPIRE
 * that refunds an unresolved feed.
 ********************************************************************/

'use strict';

// One logger for the whole service, cached at require time per the
// observability contract: getLogger() returns a lazy singleton that resolves to
// the real shipper once the entry point installs it.
const { getLogger } = require('../observability');
const log = getLogger();
const sql = require('../db/action_detail/governance_sql.js');
const { tablesPresent } = require('../db/schema_probe.js');

// DETAILS is attacker-controlled base64 JSON. Decode it for API convenience,
// while retaining the raw field for callers that need to inspect chain bytes.
// Invalid JSON becomes null rather than the undecoded string, so consumers
// cannot accidentally treat hostile bytes as a parsed metadata object. The
// renderer handles every resulting value as data and never fetches embedded URLs.
function decodeBetDetails(data, isNull){
    data['details_json'] = null;
    if(isNull(data['details']))
        return;
    try { data['details_json'] = JSON.parse(Buffer.from(String(data['details']), 'base64').toString('utf8')); }
    catch(_){ data['details_json'] = null; }
}

// Shape a format-0 feed. Its gating lists are the ones in force, as /api/bet_feed and the
// indexer's wager checks read them, with the created lists kept beside (BET_DETAIL reads only those).
async function shapeFeed({ db, config, action_index }, data){
    data['bet_kind'] = 'feed';
    data['feed_ref'] = data['action_index'];
    decodeBetDetails(data, db.util.isNull);
    data['created_allow_list'] = data['allow_list'];
    data['created_block_list'] = data['block_list'];
    const query = await tablesPresent(db, config, ['bet_edits'])
        ? sql.BET_FEED_LISTS
        : sql.BET_FEED_LISTS_PRE_EDITS;
    let rows = await db.doQuery(config, query, [action_index]);
    if(rows && rows.length){
        data['allow_list'] = rows[0].allow_list;
        data['block_list'] = rows[0].block_list;
    }
}

// The joined query needs distinct aliases to identify the cancel, resolve, and
// edit rows before their public shape is known. Once classified, expose their
// common parent as feed_ref and remove those internal discriminator columns.
function clearBetPlumbing(data){
    delete data['cancel_feed_ref']; delete data['resolve_feed_ref'];
    delete data['edit_feed_ref']; delete data['edit_status'];
}

// Declare which user-encodable wire formats this handler's page renders, and why any
// other format is left unrendered. Non-enumerable, so the declaration is not mistaken
// for a getActionData hook by anything walking a handler's keys.
function declareFormats(handler, renderedFormats, unrenderedFormats) {
    Object.defineProperties(handler, {
        renderedFormats:   { value: Object.freeze(renderedFormats) },
        unrenderedFormats: { value: Object.freeze(unrenderedFormats) },
    });
}

const BET = {
    // One BET action name covers five independently stored formats: format 0 owns
    // a bet_feeds row, format 1 a bet_cancels row, format 2 a bets row, format 3
    // a bet_resolves row, and format 4 a bet_edits row. The format-specific joins
    // stay separate because their presence and status identify the response shape.
    async queries({ db, config }) {
        let query  = null;
        let query2 = null;
        let query3 = null;
        query = await tablesPresent(db, config, ['bet_edits'])
            ? sql.BET_DETAIL
            : sql.BET_DETAIL_PRE_EDITS;
        return { query, query2, query3 };
    },
    // Normalize those joined rows into one stable response. bet_kind selects the
    // renderer, feed_ref always names the parent market, and fields from sibling
    // formats are removed so a null joined column cannot masquerade as real data.
    async afterMain(ctx, data) {
        const { db, config, action_index } = ctx;
        let fmt = db.util.isNull(data['action_format']) ? null : Number(data['action_format']);
        if(fmt !== null)
            data['outcome_labels'] = db.util.isNull(data['outcomes']) ? [] : String(data['outcomes']).split(',');
        if(!db.util.isNull(data['label']) || fmt === 0){
            await shapeFeed(ctx, data);
        } else if(!db.util.isNull(data['feed_action_index'])){
            data['bet_kind'] = 'bet';
            data['feed_ref'] = data['feed_action_index'];
        } else if(fmt === 4){
            data['bet_kind'] = 'edit';
            if(!db.util.isNull(data['edit_feed_ref']))
                data['feed_ref'] = data['edit_feed_ref'];
            data['status'] = data['edit_status'];
        } else {
            // Format 1 (cancel) / 3 (resolve). The leg's own row (bet_cancels /
            // bet_resolves) names the feed it targeted and is present whatever the
            // parse status, so it is the fallback that makes a REJECTED leg point
            // at its feed. The bet_feed_statuses row is preferred when it exists
            // because it additionally carries the status the leg drove the feed to,
            // but it is written only on the valid path.
            data['bet_kind'] = (fmt === 1) ? 'cancel' : (fmt === 3 ? 'resolve' : 'unknown');
            let legRef = db.util.isNull(data['cancel_feed_ref']) ? data['resolve_feed_ref'] : data['cancel_feed_ref'];
            if(!db.util.isNull(legRef))
                data['feed_ref'] = legRef;
            let srow = await db.doQuery(config,
                sql.BET_LEG_FEED_STATUS,
                [action_index]);
            if(srow && srow.length){
                data['feed_ref']    = srow[0].feed_action_index;
                data['feed_status'] = srow[0].feed_status;
            }
        }
        // The cancel/resolve feed refs are plumbing for the branch above; the
        // payload exposes one `feed_ref` for every shape.
        clearBetPlumbing(data);
        // The DECLARED outcome belongs to the resolve shape alone. Keep it there and
        // nowhere else: a null one on a create/wager/cancel reads like a resolve that
        // named no result, which is not a state a resolve can be in.
        if(data['bet_kind'] !== 'resolve')
            delete data['resolve_outcome'];
        // Strip the columns belonging to the OTHER shape so the payload never
        // carries a half-populated sibling (a null `amount` on a create reads
        // like a zero-stake bet).
        if(data['bet_kind'] !== 'bet'){
            delete data['outcome']; delete data['amount'];
            delete data['settled_block']; delete data['bet_status'];
        }
        if(data['bet_kind'] !== 'feed'){
            delete data['label']; delete data['outcomes']; delete data['bet_fee'];
            delete data['deadline']; delete data['refund_window']; delete data['expire_at'];
            delete data['min_amount']; delete data['allow_list']; delete data['block_list'];
            delete data['details']; delete data['closed_block']; delete data['terminal_block'];
        }
        if(data['bet_kind'] !== 'edit'){
            delete data['edit_allow_list']; delete data['edit_block_list'];
        }
    },
};

const BET_EXPIRE = {
    // BET_EXPIRE action. System-injected by the end-of-block expiry pass when a
    // feed passes expire_at unresolved, so it is transactionless (block joins off
    // actions.block_index, never through transactions) and owns NO table of its
    // own. The link exists anyway: the pass writes one bet_feed_statuses row keyed
    // by this minted action_index carrying the feed it expired plus the status it
    // drove it to, which is what this drives off - the COINPAY_EXPIRE shape with
    // the parent joined through bet_feeds for its market terms.
    queries() {
        let query  = null;
        let query2 = null;
        let query3 = null;
        query = sql.BET_EXPIRE_DETAIL;
        // The refund tally comes back as query2; afterQuery2 below counts the
        // refunded bets and sums their stakes, and afterMain seeds the zero
        // for a feed that expired with no bet left to refund.
        query2 = sql.BET_EXPIRE_REFUNDS;
        return { query, query2, query3 };
    },
    // A feed that expired with no open bets left is the normal empty case, and
    // afterQuery2 does not run when the tally query returns nothing, so seed the
    // zero here rather than letting the renderer read undefined as "unknown".
    async afterMain(ctx, data) {
        data['refund_count']  = 0;
        data['refund_amount'] = '0';
        // Derive validity: BET_EXPIRE owns no table with a status_id and `actions`
        // has no status column, so nothing stores it. The indexer mints this action
        // only past its idempotence guard, so the row exists iff the pass committed.
        data['status'] = 'valid';
    },
    // Sum in bignumber space at the indexer's own precision (bet_expire.js negates
    // the escrow with bcsub(..., 64)); a float sum of VARCHAR stakes would round a
    // large pot in the last places. Emit a FIXED-notation string at the widest
    // decimal place any stake used, never the raw bignumber: that object is not
    // structured-cloneable, and getActionData clones every cacheable payload, so
    // returning it would throw on the way into the LRU. Its toString also flips to
    // exponent notation past 1e21, which no amount field may render.
    async afterQuery2({ db }, data, results) {
        data['refund_count'] = results.length;
        let total  = '0';
        let places = 0;
        for(let row of results){
            if(db.util.isNull(row.amount)) continue;
            let raw = String(row.amount);
            let dot = raw.indexOf('.');
            if(dot !== -1) places = Math.max(places, raw.length - dot - 1);
            total = db.util.bcadd(total, raw, 64);
        }
        data['refund_amount'] = db.util.bcformat(total, places);
    },
};

function parseVoteOptions(raw, field, action_index, data){
    if(!raw) return [];
    try { return JSON.parse(raw); }
    catch(error){
        log.warn('ACTION_DETAIL_JSON_PARSE_FAILED', { action: 'VOTE', field, action_index, err: error.message });
        if(data) data['options_unparseable'] = true;
        return [];
    }
}

const VOTE = {
    // VOTE action. One action_index lands in exactly one of three tables: v0 -> polls
    // (poll definition), v1 -> votes (ballot; one row per chosen option), v3 ->
    // vote_delegations (standing per-token delegation). LEFT JOIN the two single-row
    // tables here (polls, vote_delegations); the multi-row ballot is fetched below.
    // vote_kind (set in post-processing) tells the client which shape it received.
    // Mirrors the STAKE multi-table shape (single query, COALESCE'd status).
    queries() {
        let query  = null;
        let query2 = null;
        let query3 = null;
        query = sql.VOTE_DETAIL;
        return { query, query2, query3 };
    },
    // VOTE: disambiguate the four sub-types by wire format. Older rows without a
    // format retain the row-shape probes used before formats were first-class.
    async afterMain({ db, config, action_index }, data) {
        let kind;
        if(!db.util.isNull(data['action_format'])){
            kind = ({ 0: 'poll', 1: 'ballot', 2: 'finalize', 3: 'delegation' })[Number(data['action_format'])];
        } else if(!db.util.isNull(data['poll_status'])){
            kind = 'poll';
        } else if(!db.util.isNull(data['delegator'])){
            kind = 'delegation';
        } else {
            kind = 'ballot';
        }
        data['vote_kind'] = kind;

        if(kind=='poll'){
            // A refused create still owns an inert polls row whose lifecycle column holds
            // its default, so a create that never became a poll is reported as refused
            // rather than as one accepting ballots.
            if(!db.util.isNull(data['status']) && data['status'] !== 'valid')
                data['poll_status'] = 'refused';
            // options is a JSON array of labels; callback_params a JSON array of dev params.
            data['options'] = parseVoteOptions(data['options'], 'options', action_index, data);
            if(data['callback_params']){
                try { data['callback_params'] = JSON.parse(data['callback_params']); }
                catch(_) { log.warn('ACTION_DETAIL_JSON_PARSE_FAILED', { action: 'VOTE', field: 'callback_params', action_index, err: _.message }); }
            }
        } else if(kind=='finalize'){
            // VOTE v2 (poll finalization) is system-synthesized and writes NO
            // row of its own in polls/votes/vote_delegations keyed by its own
            // action_index (it flips the v0 poll's summary and writes poll_results).
            // The three row-shape probes above all miss it, so without this it fell
            // into the ballot else-branch and the action page badged it a blank
            // 'ballot'. Resolve the finalized poll by this action's index and tag it
            // 'finalize' (mirrors the row-less ATTEST v2 / XCALL v1 de-blanking).
            let prow = await db.doQuery(config,
                sql.VOTE_FINALIZED_POLL,
                [action_index]);
            if(prow && prow.length){
                data['poll_ref']       = prow[0].poll_ref;
                data['poll_status']    = prow[0].poll_status;
                data['winning_option'] = prow[0].winning_option;
                data['options'] = parseVoteOptions(prow[0].options, 'finalize options', action_index);
            }
        } else if(kind=='ballot'){
            // A ballot's chosen options share this action_index; gather them in order.
            let rows = await db.doQuery(config,
                sql.VOTE_BALLOT_CHOICES,
                [action_index]);
            if(rows && rows.length){
                data['poll_ref'] = rows[0].poll_index;
                data['memo']     = rows[0].memo;
                let options = parseVoteOptions(rows[0].poll_options, 'ballot options', action_index);
                data['ballot']   = rows.map(r => ({
                    choice: r.choice,
                    label: options[r.choice] == null ? null : String(options[r.choice]),
                    share: r.share
                }));
                let st = await db.doQuery(config, sql.VOTE_BALLOT_STATUS, [action_index]);
                data['status']   = st && st.length ? st[0].status : null;
            } else {
                data['ballot'] = [];
            }
        }
    },
};

// BET v0 feeds, v1 cancels, v2 wagers, v3 resolves and v4 edits each own a row the
// joined detail query reads, and bet_kind picks the card for every one. VOTE v0 polls,
// v1 ballots and v3 delegations each have their own vote_kind card; the synthetic
// VOTE v2 finalization is not user-encodable. BET_EDIT shares the BET handler.
Object.defineProperty(BET, 'optionalTables', { value: Object.freeze(['bet_edits']) });
declareFormats(BET,  [0, 1, 2, 3, 4], {});
declareFormats(VOTE, [0, 1, 3], {});

module.exports = {
    BET,
    BET_EDIT: BET,
    BET_EXPIRE,
    VOTE
};
