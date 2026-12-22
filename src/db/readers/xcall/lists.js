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
 * XChain Explorer - the XCALL, ATTEST, ANCHOR and commitment lists
 *
 * One part of src/db/readers/xcall.js (the entry composes it through
 * composeReaderParts). The four paged list readers: each returns the
 * [query, args, count] triple getData runs, and none of them touches a row
 * itself, which is what sets them apart from the detail reads in the sibling
 * parts.
 *
 * Authored as a class body whose prototype is exported, like every other
 * family under src/db/: `this` is the Database instance at call time, and the
 * methods reach Database.prototype non-enumerable, by descriptor.
 *
 ********************************************************************/

'use strict';

const { CHECKPOINT_VERSIONS, CHECKPOINT_SECTION_VERSIONS_SQL } = require('../../federation_sql.js');

// Integer constants only, never caller input, so they splice in without placeholders.
const ANCHOR_VERSIONS_SQL = 'IN (' + CHECKPOINT_VERSIONS.join(', ') + ')';

// Pin the anchor leg to one row per checkpoint key (a v0 section, its v1 head and replays
// share it), ranked as ANCHOR_ACTIONS_SQL ranks them, then by section_index.
const ANCHOR_ONE_ROW_SQL = ` AND (an.action_index, an.section_index) = (SELECT a3.action_index, a3.section_index
                           FROM anchor_actions a3
                           WHERE a3.chain = an.chain AND a3.network = an.network
                             AND a3.block_index = an.block_index AND a3.checkpoint_seq = an.checkpoint_seq
                             AND a3.version ${ANCHOR_VERSIONS_SQL}
                           ORDER BY (a3.version ${CHECKPOINT_SECTION_VERSIONS_SQL}) DESC, a3.action_index DESC, a3.section_index DESC
                           LIMIT 1)`;

// A page picked in a derived table ahead of join placeholders needs its cursor and API
// offset there too, so the reader binds them itself: it takes the cursor args to lead
// its join args, and the offset as a clamped integer to splice in, as getSends does.
// Both are cleared so getData appends neither a second time.
function takePageBinding(config){
    let sql        = config.data.sql;
    let cursorArgs = sql.where.offsetArgs || [];
    let apiOffset  = Number(sql.apiOffset);
    let pageOffset = (config.type=='api' && Number.isSafeInteger(apiOffset) && apiOffset > 0)
        ? ' OFFSET ' + Math.min(apiOffset, 100000) : '';
    sql.where.offsetArgs = [];
    sql.apiOffset = 0;
    return { cursorArgs, pageOffset };
}

class XcallListReaders {
    // Get list of ATTEST actions from the consolidated `attests` table. Lists both
    // v0 (request) and v1 (response) rows; `version` + request/response status let
    // the UI tell them apart. type in {address, block, contract}.
    //
    // The block is resolved off the ACTION's own block_index and `transactions` is a
    // LEFT join, the tx-less-safe shape getHistory already uses. A mirror-applied
    // ATTEST v1 response is a system-synthesized action with a real action_index and
    // block_index but a NULL tx_index and no transactions row (attest-response-mirror
    // spec §4.4), so the older INNER chain through t1 made every such response
    // VANISH from this list rather than render incompletely. tx_hash and tx_index
    // come back NULL for those rows, which is what they are.
    async getAttestations(config){
        let sql   = config.data.sql;
        let count = `SELECT
                        count(*) as total
                    FROM
                        attests m
                        INNER JOIN actions            a1 ON (a1.action_index=m.action_index)
                        INNER JOIN blocks             b1 ON (b1.block_index=a1.block_index)
                        LEFT  JOIN transactions       t1 ON (t1.tx_index=a1.tx_index)
                        LEFT  JOIN index_addresses    a2 ON (a2.id=COALESCE(a1.source_id, t1.source_id))
                        LEFT  JOIN index_statuses     s1 ON (s1.id=m.status_id)
                        LEFT  JOIN index_transactions t2 ON (t2.id=t1.tx_hash_id)
                        LEFT  JOIN index_actions      a4 ON (a4.id=a1.action_id)
                    WHERE ` + sql.where.data;
        // The block is resolved off the ACTION's own block_index and `transactions` is a
        // LEFT join, the tx-less-safe shape getHistory already uses. A mirror-applied
        // ATTEST v1 response is a system-synthesized action with a real action_index and
        // block_index but a NULL tx_index and no transactions row (attest-response-mirror
        // spec §4.4), so the older INNER chain through t1 made every such response
        // VANISH from this list rather than render incompletely. tx_hash and tx_index
        // come back NULL for those rows, which is what they are.
        let query = `SELECT
                        a4.action,
                        m.action_index,
                        a1.action_format,
                        m.version,
                        m.request_id,
                        m.provider_id,
                        m.contract_index,
                        a2.address as source,
                        fp.address as fee_payer,
                        m.gas_escrow,
                        m.fee_amount,
                        ft.tick as fee_tick,
                        m.request_status,
                        m.response_status,
                        m.payload,
                        m.response_payload,
                        m.callback_params_json,
                        b1.block_index,
                        b1.block_time as timestamp,
                        t2.hash as tx_hash,
                        t1.tx_index,
                        s1.status
                    FROM
                        attests m
                        INNER JOIN actions            a1 ON (a1.action_index=m.action_index)
                        INNER JOIN blocks             b1 ON (b1.block_index=a1.block_index)
                        LEFT  JOIN transactions       t1 ON (t1.tx_index=a1.tx_index)
                        LEFT  JOIN index_addresses    a2 ON (a2.id=COALESCE(a1.source_id, t1.source_id))
                        LEFT  JOIN index_addresses    fp ON (fp.id=m.fee_payer_id)
                        LEFT  JOIN index_tickers      ft ON (ft.id=m.fee_tick_id)
                        LEFT  JOIN index_statuses     s1 ON (s1.id=m.status_id)
                        LEFT  JOIN index_transactions t2 ON (t2.id=t1.tx_hash_id)
                        LEFT  JOIN index_actions      a4 ON (a4.id=a1.action_id)
                    WHERE ` + sql.where.data + sql.where.offset +`
                    ORDER BY m.action_index ` + sql.order + `
                    LIMIT ` + sql.limit;
        return [query, null, count];
    }

    // List XCALL cross-chain call requests (xcalls table, VM-emitted, read-only).
    // Joins the actions/transactions/blocks chain like getAttestations; filter by
    // block / source contract / request_status (see getQueryWhereSql getXcalls branch).
    async getXcalls(config){
        let sql   = config.data.sql;
        let count = `SELECT
                        count(*) as total
                    FROM
                        xcalls m
                        INNER JOIN actions            a1 ON (a1.action_index=m.action_index)
                        INNER JOIN blocks             b1 ON (b1.block_index=a1.block_index)
                        LEFT  JOIN transactions       t1 ON (t1.tx_index=a1.tx_index)
                        LEFT  JOIN index_addresses    a2 ON (a2.id=COALESCE(a1.source_id, t1.source_id))
                        LEFT  JOIN index_statuses     s1 ON (s1.id=m.status_id)
                        LEFT  JOIN index_transactions t2 ON (t2.id=t1.tx_hash_id)
                        LEFT  JOIN index_actions      a4 ON (a4.id=a1.action_id)
                    WHERE ` + sql.where.data;
        let query = `SELECT
                        a4.action,
                        m.action_index,
                        a1.action_format,
                        m.version,
                        m.call_id,
                        m.contract_index,
                        a2.address as source,
                        m.target_chain,
                        m.target_contract_index,
                        m.method,
                        m.gas_limit,
                        m.cross_hops,
                        m.callback_method,
                        m.deadline_block,
                        m.request_status,
                        m.result_status,
                        m.resolved_block,
                        m.callback_action_index,
                        b1.block_index,
                        b1.block_time as timestamp,
                        t2.hash as tx_hash,
                        t1.tx_index,
                        s1.status
                    FROM
                        xcalls m
                        INNER JOIN actions            a1 ON (a1.action_index=m.action_index)
                        INNER JOIN blocks             b1 ON (b1.block_index=a1.block_index)
                        LEFT  JOIN transactions       t1 ON (t1.tx_index=a1.tx_index)
                        LEFT  JOIN index_addresses    a2 ON (a2.id=COALESCE(a1.source_id, t1.source_id))
                        LEFT  JOIN index_statuses     s1 ON (s1.id=m.status_id)
                        LEFT  JOIN index_transactions t2 ON (t2.id=t1.tx_hash_id)
                        LEFT  JOIN index_actions      a4 ON (a4.id=a1.action_id)
                    WHERE ` + sql.where.data + sql.where.offset +`
                    ORDER BY m.action_index ` + sql.order + `
                    LIMIT ` + sql.limit;
        return [query, null, count];
    }

    // List ANCHOR checkpoint records from anchor_actions. Joins the
    // actions/transactions/blocks chain like getAttestations/getXcalls.
    // type in {block, chain, network, status}.
    //
    // A v0 BUNDLE is N sibling rows sharing one action_index, one per checkpointed
    // chain, each carrying its own chain/block_index/checkpoint_seq/roots. That is
    // exactly why the bundle was stored one row per section: every per-chain reader,
    // this list and its `chain` filter included, keeps working unchanged and simply
    // lists the section rows. section_index is projected so a reader can tell two
    // sections of one bundle apart, and it breaks the ORDER BY tie the shared
    // action_index would otherwise leave to the server.
    async getAnchors(config){
        let sql   = config.data.sql;
        let sectionOrder = sql.keysetPartOrders ? sql.keysetPartOrders[1] : 'ASC';
        let count = `SELECT
                        count(*) as total
                    FROM
                        anchor_actions m
                        INNER JOIN actions            a1 ON (a1.action_index=m.action_index)
                        INNER JOIN transactions       t1 ON (t1.tx_index=a1.tx_index)
                        INNER JOIN blocks             b1 ON (b1.block_index=t1.block_index)
                        LEFT  JOIN index_statuses     s1 ON (s1.id=m.status_id)
                        LEFT  JOIN index_transactions t2 ON (t2.id=t1.tx_hash_id)
                        LEFT  JOIN index_actions      a4 ON (a4.id=a1.action_id)
                    WHERE ` + sql.where.data;
        let query = `SELECT
                        a4.action,
                        m.action_index,
                        m.section_index,
                        a1.action_format,
                        m.version,
                        m.chain,
                        m.network,
                        m.block_index,
                        m.block_hash,
                        m.ledger_hash,
                        m.actions_hash,
                        m.contract_hash,
                        m.checkpoint_seq,
                        m.snapshot_block,
                        m.match_batch_seq,
                        m.match_count,
                        m.batch_crc32,
                        LOWER(NULLIF(m.body_sha256, '')) as body_sha256,
                        m.total_chunks,
                        m.chunk_index,
                        m.state_root,
                        m.state_root_version,
                        m.block_merkle_root,
                        m.block_merkle_version,
                        m.validator_signatures,
                        m.block_index_doge,
                        b1.block_time as timestamp,
                        t2.hash as tx_hash,
                        t1.tx_index,
                        s1.status
                    FROM
                        anchor_actions m
                        INNER JOIN actions            a1 ON (a1.action_index=m.action_index)
                        INNER JOIN transactions       t1 ON (t1.tx_index=a1.tx_index)
                        INNER JOIN blocks             b1 ON (b1.block_index=t1.block_index)
                        LEFT  JOIN index_statuses     s1 ON (s1.id=m.status_id)
                        LEFT  JOIN index_transactions t2 ON (t2.id=t1.tx_hash_id)
                        LEFT  JOIN index_actions      a4 ON (a4.id=a1.action_id)
                    WHERE ` + sql.where.data + sql.where.offset +`
                    ORDER BY m.action_index ` + sql.order + `, m.section_index ` + sectionOrder + `
                    LIMIT ` + sql.limit;
        return [query, null, count];
    }

    // Per-block SPV commitments (state_tree_roots), decorated with the covering
    // hub-mirrored state_checkpoints row (if any) and the local ANCHOR action that carried
    // it (if any). The three legs live in three places and are not casually joinable:
    // state_tree_roots is this coin's own indexer DB (no action chain, one row per block,
    // unique on (chain, network, block_index)); state_checkpoints is the co-located
    // hub-mirror schema reached via checkpointSource, DB-qualified but on the SAME
    // connection pool as the indexer DB (checkpointDb is registered ONLY when it shares
    // host/port/user/pass with that pool), which is exactly what the co-location guarantee
    // is FOR; anchor_actions is this same coin's own local indexer DB, parsed from the
    // DOGE-only ANCHOR action, so on a non-DOGE deployment that leg is structurally always
    // empty - the same limitation getAnchors already carries reading the same table.
    //
    // Both decoration legs are LEFT JOINs correlated on this row's own block_index, so a
    // block with no covering checkpoint yet (normal near the tip: checkpoints cut on a
    // cadence) or no carrying ANCHOR yet (anchoring batches several heights) comes back
    // with those columns NULL rather than the row vanishing. checkpointSource still
    // throws when this coin has no co-located hub DB configured at ALL, which is a
    // deployment misconfiguration and a different case entirely.
    //
    // Reuses the exact latest-per-height predicate getCheckpoints established rather than
    // a third, differently-bounded checkpoint query, and applies the identical shape to
    // the anchor leg's own latest-checkpoint_seq-per-height lookup. The anchor leg then
    // pins one row (ANCHOR_ONE_ROW_SQL), because the paging cursor assumes one row per
    // height.
    //
    // Each leg costs correlated subqueries per joined row, so neither may run over the
    // whole table. The page is picked from state_tree_roots alone in a derived table and
    // the legs decorate only its rows; as the outer side of both LEFT JOINs it is joined
    // first whatever the planner estimates. The count reads the base table alone: a LEFT
    // JOIN pinned to at most one row can neither add nor drop a root row.
    async getCommitments(config){
        let sql      = config.data.sql;
        let src      = this.checkpointSource(config);
        let scFilter = src.filter.replace(/\b(chain|network)\b/g, 'sc.$1');
        let latest   = this.latestCheckpointPredicate(src, 'sc');
        // anchor_actions.chain/network name the CHECKPOINTED chain (the same convention
        // state_checkpoints uses), not the chain the ANCHOR transaction landed on, so this
        // coin's own (chain, network) identity is the correct filter here too: block_index
        // alone is not unique across chains on the DOGE deployment, where one local table
        // holds commitments for all three.
        let anFilter = ' AND an.chain = ? AND an.network = ?';
        let anLatest = ` AND an.checkpoint_seq = (SELECT MAX(a2.checkpoint_seq) FROM anchor_actions a2
                           WHERE a2.block_index = an.block_index AND a2.chain = ? AND a2.network = ?
                             AND a2.version ${ANCHOR_VERSIONS_SQL})${ANCHOR_ONE_ROW_SQL}`;
        let { cursorArgs, pageOffset } = takePageBinding(config);
        let whereArgs = (config.data.type=='block') ? [config.data.search] : [];
        let count = `SELECT
                        count(*) as total
                    FROM
                        state_tree_roots m
                    WHERE ` + sql.where.data;
        let query = `SELECT
                        m.block_index,
                        m.balances_root,
                        m.stakes_root,
                        m.state_root,
                        m.block_merkle_root,
                        m.contract_state_root,
                        m.computed_at,
                        sc.checkpoint_seq        AS checkpoint_seq,
                        sc.snapshot_block        AS checkpoint_snapshot_block,
                        sc.created_at            AS checkpoint_created_at,
                        JSON_LENGTH(sc.validator_signatures) AS checkpoint_signer_count,
                        an.action_index          AS anchor_action_index,
                        an.version               AS anchor_version
                    FROM
                        (SELECT
                            m.block_index, m.balances_root, m.stakes_root, m.state_root,
                            m.block_merkle_root, m.contract_state_root, m.computed_at
                        FROM
                            state_tree_roots m
                        WHERE ` + sql.where.data + sql.where.offset + `
                        ORDER BY m.block_index ` + sql.order + `
                        LIMIT ` + sql.limit + pageOffset + `) m
                        LEFT JOIN ${src.table} sc ON sc.block_index = m.block_index${scFilter}${latest.sql}
                        LEFT JOIN anchor_actions an ON an.block_index = m.block_index${anFilter}${anLatest}
                    ORDER BY m.block_index ` + sql.order;
        // Left-to-right text order: the WHERE type-bound value (present only when
        // type='block'), the cursor, then both JOIN ON clauses (checkpoint filter + latest,
        // then anchor filter + latest). The count carries only the type-bound value, so it
        // takes its own args as a [sql, args] pair.
        let args = [...whereArgs, ...cursorArgs, ...src.filterParams, ...latest.params, ...src.filterParams, ...src.filterParams];
        return [query, args, [count, whereArgs]];
    }
}

module.exports = XcallListReaders.prototype;
