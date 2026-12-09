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
 * XChain Explorer - the site search
 *
 * getSearch counts matches per panel and returns the requested panel's rows:
 * bounded prefix lookups for addresses, transactions, broadcasts and tokens, and the
 * FULLTEXT match for contracts.
 *
 * Two panels depend on an index the connected replica may not carry, so both ask
 * the schema probe first instead of letting the statement find out. The contract
 * MATCH needs the FULLTEXT index over (meta_name, meta_description); without it the
 * statement is error 1191, so the panel counts zero and runs nothing. The token
 * panel always matches on the tick through its prefix index, and adds the
 * description prefix only when a B-tree index leads with tokens.description: an
 * unindexed `description LIKE 'x%'` reads every token row on a term that matches
 * nothing, and a LIMIT cannot bound a miss.
 *
 * One part of src/db/readers/action_detail_io.js (the entry composes it through
 * composeReaderParts). Authored as a class body whose prototype is exported,
 * like every other family under src/db/: `this` is the Database instance at
 * call time, and the methods reach Database.prototype non-enumerable, by
 * descriptor.
 *
 ********************************************************************/

'use strict';

const { indexPresent, setIndexAbsent, isMissingFulltextError } = require('../../schema_probe.js');

const CONTRACT_FT_COLUMNS = ['meta_name', 'meta_description'];
const TOKEN_DESC_COLUMNS  = ['description'];

// The memo the broadcast panel matches, compared the way broadcasts.message is
// (utf8mb4_general_ci, case-insensitive). index_memos.memo is byte-exact upstream
// (utf8mb4_nopad_bin) because interning compares by equality, so a bare LIKE on it
// would match case-sensitively while the message half ignores case. CONVERT first,
// then COLLATE: a replica that has not run the memo migrations still holds memo as
// utf8mb3, where a bare COLLATE utf8mb4_general_ci is a charset error that would
// fail the whole search.
const memoFolded = alias => `CONVERT(${alias}.memo USING utf8mb4) COLLATE utf8mb4_general_ci`;

// Split the broadcast OR into independently bounded prefix branches. The message
// branch can seek a message index, while the memo branch starts at index_memos and
// resolves matching memo ids through broadcasts.memo_id. The fold remains on memo:
// its byte-exact upstream index cannot serve this comparison, but removing it would
// make memo matching case-sensitive and change existing results. UNION deduplicates
// a broadcast whose message and memo both match. For a page, each branch first keeps
// its newest possible rows; the caller joins those ids back to the display columns
// and applies the final order and limit.
function broadcastHitsQuery(limit, forPage){
    const orderBy    = forPage ? ' ORDER BY b.action_index DESC' : '';
    const messageHit = `SELECT b.action_index FROM broadcasts b WHERE b.message LIKE ?`;
    const memoHit    = `SELECT b.action_index FROM index_memos m INNER JOIN broadcasts b ON (b.memo_id=m.id) WHERE ${memoFolded('m')} LIKE ?`;
    return `(${messageHit}${orderBy} LIMIT ${limit}) UNION (${memoHit}${orderBy} LIMIT ${limit})`;
}

// The token hits, for the caller to bound with its own LIMIT. The tick branch is
// driven from index_tickers by its prefix index and joins tokens on tick_id; it is
// an inner join because a token with no ticker row can never match a tick. The
// description branch exists only when an index serves it. Each UNION member carries
// its own LIMIT, in the caller's order, so the union still holds the first `limit`
// hits overall, and UNION (not UNION ALL) keeps a token that matches both branches
// once, as the single OR did. A count reads ids alone; a page also carries the sort
// key (see searchTokenQuery). Never the TEXT tick itself: a TEXT column in a derived
// table or a sorted join forces an on-disk temporary table.
//
// Ticks are stored upper-case in a case-sensitive column, so a term typed in
// another case also needs its upper-cased prefix (tickFolded). That is a second tick
// member of the same shape, not a COLLATE or UPPER() on the column, so each tick
// member stays a prefix range scan on the tick index.
function tokenHitsQuery(descIndexed, limit, forPage, tickFolded){
    const cols     = forPage ? 't1.id, LEFT(t2.tick, 250) AS tick_key' : 't1.id';
    const orderBy  = forPage ? ' ORDER BY tick_key ASC, t1.id ASC' : '';
    const tickHits = `SELECT ${cols} FROM index_tickers t2 INNER JOIN tokens t1 ON (t1.tick_id=t2.id) WHERE t2.tick LIKE ?`;
    const members  = tickFolded ? [tickHits, tickHits] : [tickHits];
    if(descIndexed)
        members.push(`SELECT ${cols} FROM tokens t1 LEFT JOIN index_tickers t2 ON (t2.id=t1.tick_id) WHERE t1.description LIKE ?`);
    if(members.length === 1)
        return tickHits + orderBy;
    return members.map(member => `(${member}${orderBy} LIMIT ${limit})`).join(' UNION ');
}

// The search terms every panel binds. `like` is the typed prefix pattern. Ticks are
// stored upper-case, so `tickUpper` is the upper-cased pattern, or null when it is
// the same as the typed one. Transaction hashes are lower-case hex, so a hex-only
// term binds lower-cased as `hash`. Addresses keep the typed case: base58 and bech32
// are not case-folded alike.
function searchTerms(searchRaw, like){
    const upper = like.toUpperCase();
    return {
        like,
        tickUpper: upper === like ? null : upper,
        hash:      /^[0-9a-f]+$/i.test(searchRaw) ? like.toLowerCase() : like
    };
}

// The bind list for the token hits: the typed tick prefix, the upper-cased one when
// it differs, then the description pattern when that branch exists.
function tokenArgs(terms, descIndexed){
    const args = [terms.like];
    if(terms.tickUpper)
        args.push(terms.tickUpper);
    if(descIndexed)
        args.push(terms.like);
    return args;
}

// Build bounded panel counts. The contract panel joins the list only when its
// sanitized FULLTEXT term survived and its index exists, so an operator-only term
// or an unindexed replica counts zero contracts without running a match nobody can
// serve.
function searchCountQueries(terms, ftTerm, indexes){
    const search = terms.like;
    let byType = {
        address:     { query: `SELECT 1 FROM index_addresses WHERE address LIKE ?`, args: [search] },
        transaction: { query: `SELECT 1 FROM transactions t1 LEFT JOIN index_transactions t2 ON (t2.id=t1.tx_hash_id) WHERE t2.hash LIKE ?`, args: [terms.hash] },
        broadcast:   { query: broadcastHitsQuery(100, false), args: [search, search] },
        token:       { query: tokenHitsQuery(indexes.tokenDescription, 100, false, !!terms.tickUpper), args: tokenArgs(terms, indexes.tokenDescription) },
        contract:    { query: `SELECT 1 FROM contracts m WHERE MATCH (m.meta_name, m.meta_description) AGAINST (? IN BOOLEAN MODE)`, args: [ftTerm] }
    };
    if(ftTerm === '' || !indexes.contractFulltext) delete byType.contract;
    return Object.keys(byType).map((type) => ({
        type,
        query: `SELECT COUNT(*) AS count FROM (${byType[type].query} LIMIT 100) bounded_matches`,
        args: byType[type].args
    }));
}

// Ask the probe which optional indexes this replica carries. The contract probe is
// skipped when the term sanitized to nothing, since no MATCH would run anyway.
async function searchIndexes(db, config, ftTerm){
    let [contractFulltext, tokenDescription] = await Promise.all([
        ftTerm === '' ? false : indexPresent(db, config, 'contracts', CONTRACT_FT_COLUMNS, true),
        indexPresent(db, config, 'tokens', TOKEN_DESC_COLUMNS, false)
    ]);
    return { contractFulltext, tokenDescription };
}

// A contract MATCH that still raises 1191 means the index went away after the probe
// answered; record that so the next search skips the statement. Any other error,
// and any error from another panel, propagates.
function absorbMissingFulltext(db, config, type, error){
    if(type !== 'contract' || !isMissingFulltextError(error))
        throw error;
    setIndexAbsent(db, config, 'contracts', CONTRACT_FT_COLUMNS, true);
}

async function runSearchCounts(db, config, countQueries){
    let settled = await Promise.allSettled(countQueries.map(q => db.doQuery(config, q.query, q.args)));
    let countResults = [];
    for(let i = 0; i < settled.length; i++){
        let result = settled[i];
        if(result.status === 'fulfilled'){
            countResults.push(result.value);
            continue;
        }
        absorbMissingFulltext(db, config, countQueries[i].type, result.reason);
        countResults.push([]);
    }
    return countResults;
}

// Fold the counted rows onto the totals block, and return the count for the panel
// the caller asked for.
function applySearchCounts(data, countQueries, countResults, dataType){
    let total = 0;
    for(let i = 0; i < countQueries.length; i++){
        let results = countResults[i];
        let type    = countQueries[i].type;
        if(results && results.length){
            let cnt = Number(results[0].count);
            if(type=='address')     data.totals.addresses    = cnt;
            if(type=='broadcast')   data.totals.broadcasts   = cnt;
            if(type=='contract')    data.totals.contracts    = cnt;
            if(type=='token')       data.totals.tokens       = cnt;
            if(type=='transaction') data.totals.transactions = cnt;
            if(type==dataType)      total = cnt;
        }
    }
    return total;
}

// The bind list for the requested panel: the LIKE pattern once, twice where the
// panel searches two columns, and the FULLTEXT term alone for contracts.
function searchPageArgs(dataType, terms, ftTerm, indexes){
    let args  = [terms.like];
    if(dataType=='broadcast')
        args.push(terms.like);
    if(dataType=='token')
        args = tokenArgs(terms, indexes.tokenDescription);
    if(dataType=='transaction')
        args = [terms.hash];
    // The contract panel binds the FULLTEXT term, not the LIKE pattern.
    if(dataType=='contract')
        args = [ftTerm];
    return args;
}

// The three LIKE panels. False when the requested panel is not one of them.
function searchLikeQuery(dataType, searchLimit){
    let query = false;
    if(dataType=='address')
        query = `SELECT
                            address
                        FROM
                            index_addresses
                        WHERE
                            address LIKE ?
                        ORDER BY address ASC
                        LIMIT ` + searchLimit;
    if(dataType=='transaction')
        query = `SELECT
                            t2.hash
                        FROM
                            transactions t1
                            LEFT  JOIN index_transactions t2 ON (t2.id=t1.tx_hash_id)
                        WHERE
                            t2.hash LIKE ?
                        ORDER BY t2.hash ASC
                        LIMIT ` + searchLimit;
    if(dataType=='broadcast')
        query = `SELECT
                            b.message,
                            m.memo,
                            b.action_index,
                            s.status
                        FROM
                            (${broadcastHitsQuery(searchLimit, true)}) hits
                            INNER JOIN broadcasts      b ON (b.action_index=hits.action_index)
                            LEFT  JOIN index_memos    m ON (m.id=b.memo_id)
                            LEFT  JOIN index_statuses s ON (s.id=b.status_id)
                        ORDER BY b.action_index DESC
                        LIMIT ` + searchLimit;
    return query;
}

// The token page. Tick-only, it reads straight off the tick prefix index; with the
// description branch, the bounded hit ids are joined back to tokens and tickers for
// the column list and ordered once more, since a UNION carries no order of its own.
// The sort key is LEFT(tick, 250), a VARCHAR the derived table can hold in memory
// and that sorts exactly as tick does, because a tick is at most 250 characters and
// index_tickers holds tick(250) UNIQUE under a binary collation; sorting on the
// derived table alone also spares the outer join a temporary table. The token id
// follows the key in every hit sort, since a token with no ticker row shares the NULL
// key and several tokens can share one tick_id, and a LIMIT must cut the same rows
// on every request.
function searchTokenQuery(searchLimit, descIndexed, tickFolded){
    if(!descIndexed && !tickFolded)
        return `SELECT
                            t2.tick,
                            t1.description
                        FROM
                            index_tickers t2
                            INNER JOIN tokens t1 ON (t1.tick_id=t2.id)
                        WHERE
                            t2.tick LIKE ?
                        ORDER BY t2.tick ASC
                        LIMIT ` + searchLimit;
    return `SELECT
                            t2.tick,
                            t1.description
                        FROM
                            (${tokenHitsQuery(descIndexed, searchLimit, true, tickFolded)}) hits
                            INNER JOIN tokens        t1 ON (t1.id=hits.id)
                            LEFT  JOIN index_tickers t2 ON (t2.id=t1.tick_id)
                        ORDER BY hits.tick_key ASC, hits.id ASC
                        LIMIT ` + searchLimit;
}

// The two remaining panels, given whatever the LIKE panels resolved to: tokens,
// and contracts through the FULLTEXT match.
function searchNamedQuery(dataType, searchLimit, query, indexes, tickFolded){
    if(dataType=='token')
        query = searchTokenQuery(searchLimit, indexes.tokenDescription, tickFolded);
    if(dataType=='contract'){
        query = `SELECT
                            m.action_index,
                            m.meta_name,
                            m.meta_version,
                            m.meta_description
                        FROM
                            contracts m
                        WHERE
                            MATCH (m.meta_name, m.meta_description) AGAINST (? IN BOOLEAN MODE)
                        ORDER BY m.action_index DESC
                        LIMIT ` + searchLimit;
    }
    return query;
}

// Reshape contract hits into what the results row navigates by.
function shapeContractHits(db, config, data){
    // A contract hit carries the derived address the reader actually
    // navigates by (C:<CHAIN>:<action_index>, the same derivation
    // getContractBalance uses) and a bounded description snippet: the
    // column holds up to 512 bytes, which is a paragraph in a results row.
    let chain = db.baseCoin ? (db.baseCoin[config.coin] || config.coin) : config.coin;
    data.data = data.data.map((row) => ({
        action_index:     row.action_index,
        contract_address: 'C:' + chain + ':' + row.action_index,
        meta_name:        db.util.isNull(row.meta_name)    ? null : row.meta_name,
        meta_version:     db.util.isNull(row.meta_version) ? null : row.meta_version,
        snippet:          db.metaSnippet(row.meta_description)
    }));
}

async function runSearchPage(db, config, page, data, total){
    let { dataType, searchLimit, terms, ftTerm, indexes } = page;
    let args  = searchPageArgs(dataType, terms, ftTerm, indexes);
    let query = searchNamedQuery(dataType, searchLimit, searchLikeQuery(dataType, searchLimit), indexes, !!terms.tickUpper);
    if(!query)
        return total;
    try {
        let results = await db.doQuery(config, query, args);
        if(results && results.length)
            data.data = results;
    } catch(error){
        absorbMissingFulltext(db, config, dataType, error);
        data.totals.contracts = 0;
        return 0;
    }
    if(dataType=='contract' && Array.isArray(data.data))
        shapeContractHits(db, config, data);
    return total;
}

class SearchReaders {
    async getSearch(config){
        const SEARCH_MIN_LENGTH = 3;
        const SEARCH_MAX_BYTES  = 256;
        const SEARCH_MAX_ROWS   = 100;
        const searchRaw = (config.data.search || '').trim();
        // Keep public search work within the indexed field sizes and URL use case.
        if(searchRaw.length < SEARCH_MIN_LENGTH || Buffer.byteLength(searchRaw, 'utf8') > SEARCH_MAX_BYTES){
            return [{ data: [], totals: { addresses: 0, broadcasts: 0, contracts: 0, tokens: 0, transactions: 0 } }, null, 0];
        }
        let dataType    = config.data.type;
        let terms       = searchTerms(searchRaw, this.util.escapeLike(searchRaw) + '%');
        let total       = 0;
        let sql  = config.data.sql;
        const searchLimit = Math.min(Number(sql.limit) || SEARCH_MAX_ROWS, SEARCH_MAX_ROWS);
        // The contract panel is the ONE panel that is not a LIKE (spec 2.6): contracts
        // carry a FULLTEXT index over (meta_name, meta_description), so a name or
        // description word is matched through it rather than by a leading-% scan. Its
        // term is sanitized for BOOLEAN MODE and can come back empty when it contains
        // only operator characters, which leaves the contract total at zero, as does
        // a replica that does not carry the index.
        let ftTerm = this.fulltextTerm(searchRaw);
        let data = {
            data: [],
            totals: {
                addresses:    0,
                broadcasts:   0,
                contracts:    0,
                tokens:       0,
                transactions: 0
            },
        };
        let indexes      = await searchIndexes(this, config, ftTerm);
        let countQueries = searchCountQueries(terms, ftTerm, indexes);
        let countResults = await runSearchCounts(this, config, countQueries);
        total = applySearchCounts(data, countQueries, countResults, dataType);
        if(total)
            total = await runSearchPage(this, config, { dataType, searchLimit, terms, ftTerm, indexes }, data, total);
        return [data, null, total]
    }
}

module.exports = SearchReaders.prototype;
