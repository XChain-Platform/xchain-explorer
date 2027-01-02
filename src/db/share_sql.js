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
 * XChain Explorer - Database statements: link preview cards
 *
 * The statements behind src/share/. A card is read in a small fixed number of
 * statements, so what the token page asks in several is folded together here:
 * the token row brings the FILE its description names and its newest linked
 * picture, and one statement answers for a whole FILE, in one part or many.
 *
 ********************************************************************/

'use strict';

const { TOKEN_FILE_JOINS, TOKEN_FILE_WHERE } = require('./readers/action_detail_io/file_links.js');

// The pictures a card can draw, by the type their publisher declared.
const PICTURE_TYPES_SQL = "'image/png','image/jpeg','image/jpg','image/gif','image/webp'";

// The place of one FILE among the FILEs of its transaction, which selects its
// fields out of a batched action string.
const fileRank = (action) => `(SELECT COUNT(*) FROM actions fa INNER JOIN index_actions ia ON (ia.id=fa.action_id)
                        WHERE fa.tx_index=${action}.tx_index AND ia.action='FILE' AND fa.action_index<${action}.action_index)`;
const fileTotal = (action) => `(SELECT COUNT(*) FROM actions fa INNER JOIN index_actions ia ON (ia.id=fa.action_id)
                        WHERE fa.tx_index=${action}.tx_index AND ia.action='FILE')`;

// One token by name or by ticker id. The document joins on the number behind
// "action:", read once from the one token row, so it stays a unique-key seek.
// Args: the base coin for the "action:<COIN>:<index>" form, then the name or id.
const tokenCardQuery = (byId) => `SELECT
                    t2.tick,
                    t1.tick_id,
                    t1.supply,
                    t1.max_supply,
                    t1.decimals,
                    t1.description,
                    t1.lock_max_supply,
                    df.action_index AS doc_index,
                    dh.hash AS doc_hash,
                    (dg.action_index IS NOT NULL) AS doc_gated,
                    CASE WHEN da.tx_index IS NULL THEN NULL ELSE ${fileRank('da')} END AS doc_ordinal,
                    CASE WHEN da.tx_index IS NULL THEN NULL ELSE ${fileTotal('da')} END AS doc_count,
                    (SELECT m.action_index
                        FROM mappings_files m
                        ${TOKEN_FILE_JOINS}
                        INNER JOIN index_mime_types   t3 ON (t3.id=f1.type_id AND t3.type IN (${PICTURE_TYPES_SQL}))
                        LEFT  JOIN gated_files        gf ON (gf.action_index=f1.action_index)
                        WHERE m.id=t1.tick_id AND ${TOKEN_FILE_WHERE} AND gf.action_index IS NULL
                        ORDER BY m.action_index DESC
                        LIMIT 1) AS linked_picture
                FROM
                    index_tickers t2
                    INNER JOIN tokens             t1 ON (t1.tick_id=t2.id)
                    LEFT  JOIN files              df ON (df.action_index=CASE
                        WHEN LOWER(TRIM(t1.description)) REGEXP CONCAT('^action:(', ?, ':)?[0-9]+$')
                        THEN CAST(SUBSTRING_INDEX(TRIM(t1.description), ':', -1) AS UNSIGNED) END)
                    LEFT  JOIN gated_files        dg ON (dg.action_index=df.action_index)
                    LEFT  JOIN actions            da ON (da.action_index=df.action_index)
                    LEFT  JOIN transactions       dt ON (dt.tx_index=da.tx_index)
                    LEFT  JOIN index_transactions dh ON (dh.id=dt.tx_hash_id)
                WHERE
                    ${byId ? 't2.id=?' : 't2.tick=?'}
                LIMIT 1`;

// One FILE with everything needed to fetch its bytes: a plain FILE is one row, a
// FILE in several parts is one row for each part. Arg: the action index.
const FILE_CARD_QUERY = `SELECT
                    f1.action_index AS file_index,
                    f1.name,
                    mt.type,
                    h1.hash AS file_tx_hash,
                    CASE WHEN gf.action_index IS NULL THEN 0 ELSE 1 END AS gated,
                    CASE WHEN a1.tx_index IS NULL THEN NULL ELSE ${fileRank('a1')} END AS file_ordinal,
                    CASE WHEN a1.tx_index IS NULL THEN NULL ELSE ${fileTotal('a1')} END AS file_count,
                    fm.action_index AS manifest_action_index,
                    ms.status AS manifest_status,
                    fm.file_hash,
                    fm.total_parts,
                    fm.total_bytes,
                    NULL AS parts_received,
                    (SELECT MAX(fc.result) FROM file_completions fc WHERE fc.manifest_action_index=fm.action_index) AS completion_result,
                    h1.hash AS manifest_tx_hash,
                    a1.block_index AS manifest_block_index,
                    fp.part_index AS position,
                    fp.action_index AS part_action_index,
                    fp.block_index AS part_block_index,
                    ph.hash AS part_tx_hash,
                    fp.byte_length,
                    fp.part_digest
                FROM
                    files f1
                    LEFT  JOIN index_mime_types   mt ON (mt.id=f1.type_id)
                    LEFT  JOIN gated_files        gf ON (gf.action_index=f1.action_index)
                    LEFT  JOIN actions            a1 ON (a1.action_index=f1.action_index)
                    LEFT  JOIN transactions       t1 ON (t1.tx_index=a1.tx_index)
                    LEFT  JOIN index_transactions h1 ON (h1.id=t1.tx_hash_id)
                    LEFT  JOIN file_manifests     fm ON (fm.action_index=f1.action_index)
                    LEFT  JOIN index_statuses     ms ON (ms.id=fm.status_id)
                    LEFT  JOIN file_parts         fp ON (fp.source_id=fm.source_id AND fp.file_hash=fm.file_hash
                        AND fp.part_index<fm.total_parts
                        AND fp.action_index=(SELECT MIN(c.action_index) FROM file_parts c
                            INNER JOIN index_statuses cs ON (cs.id=c.status_id)
                            WHERE c.source_id=fm.source_id AND c.file_hash=fm.file_hash
                              AND c.part_index=fp.part_index AND cs.status='valid'))
                    LEFT  JOIN actions            pa ON (pa.action_index=fp.action_index)
                    LEFT  JOIN transactions       pt ON (pt.tx_index=pa.tx_index)
                    LEFT  JOIN index_transactions ph ON (ph.id=pt.tx_hash_id)
                WHERE
                    f1.action_index=?
                ORDER BY position ASC
                LIMIT ?`;

// The stored bytes of some transactions, each up to a size. Args: that size, then
// the hashes. The name of the decoder's database comes from the config and cannot
// be bound, so a name outside this alphabet is refused.
function storedBytesQuery(decoderDb, count){
    if(typeof decoderDb !== 'string' || !/^[A-Za-z0-9_$]+$/.test(decoderDb)) return null;
    return 'SELECT t2.hash, CASE WHEN OCTET_LENGTH(t1.raw_data)<=? THEN t1.raw_data END AS raw_data, t1.data ' +
        'FROM `' + decoderDb + '`.transactions t1 ' +
        'INNER JOIN `' + decoderDb + '`.index_transactions t2 ON (t2.id=t1.tx_hash_id) ' +
        'WHERE t2.hash IN (' + new Array(count).fill('?').join(',') + ')';
}

// The page behind the number in a card's address. Both are unique-key seeks.
const ADDRESS_BY_NUMBER_QUERY = 'SELECT address AS id FROM index_addresses WHERE id=? LIMIT 1';
const TX_BY_NUMBER_QUERY = `SELECT h1.hash AS id
                FROM transactions t1
                INNER JOIN index_transactions h1 ON (h1.id=t1.tx_hash_id)
                WHERE t1.tx_index=? LIMIT 1`;

module.exports = { tokenCardQuery, FILE_CARD_QUERY, storedBytesQuery, ADDRESS_BY_NUMBER_QUERY, TX_BY_NUMBER_QUERY };
