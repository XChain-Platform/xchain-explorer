// Copyright © 2025-2026 Dankest, LLC
// SPDX-License-Identifier: AGPL-3.0-or-later

'use strict';

const { indexPresent, isMissingTableError } = require('../../schema_probe.js');

const FILE_LINK_LIMIT = 10;
const TOKEN_FILE_JOINS = `
                INNER JOIN files              f1 ON (f1.action_index=m.action_index)
                INNER JOIN actions            a1 ON (a1.action_index=f1.action_index)
                INNER JOIN index_statuses     s1 ON (s1.id=f1.status_id AND s1.status='valid')
                INNER JOIN blocks             b1 ON (b1.block_index=a1.block_index)`;
const TOKEN_FILE_WHERE = 'm.type_id=1';

// The same mapping table the token page lists its files from, read from the file's side.
// One row past the cap tells the page that there are more.
const FILE_LINKED_TOKENS_QUERY = `SELECT DISTINCT t4.tick
            FROM
                mappings_files m
                ${TOKEN_FILE_JOINS}
                INNER JOIN index_tickers      t4 ON (t4.id=m.id)
            WHERE m.action_index=? AND ${TOKEN_FILE_WHERE}
            ORDER BY t4.tick ASC
            LIMIT ${FILE_LINK_LIMIT + 1}`;

// Only the ticker is returned: a name a token gives itself can imitate another token.
async function fileLinkedTokens(db, config, actionIndex){
    // A schema without the table, or without the index this lookup needs, gets no field.
    if(!(await indexPresent(db, config, 'mappings_files', ['action_index'], false))) return {};
    let rows;
    try {
        rows = await db.doQuery(config, FILE_LINKED_TOKENS_QUERY, [actionIndex],
            null, { suppressErrorLog: true });
    } catch(error){
        if(isMissingTableError(error)) return {};
        throw error;
    }
    return {
        linked_tokens: (rows || []).slice(0, FILE_LINK_LIMIT).map(row => ({ tick: row.tick })),
        linked_tokens_more: (rows || []).length > FILE_LINK_LIMIT
    };
}

// Only the detail read of a whole FILE carries the fields: not lists, payloads or file parts.
async function withLinkedTokens(db, config, view, data){
    if(view === 'rows' || view === 'payload' || data?.action !== 'FILE'
        || Number(data.action_format) === 2 || data.file_part) return data;
    return { ...data, ...await fileLinkedTokens(db, config, config.data.search) };
}

module.exports = { FILE_LINK_LIMIT, TOKEN_FILE_JOINS, TOKEN_FILE_WHERE, withLinkedTokens };
