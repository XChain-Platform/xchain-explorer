/*********************************************************************
 *
 * Copyright © 2025-2026 Dankest, LLC
 * SPDX-License-Identifier: AGPL-3.0-or-later
 *
 ********************************************************************/

'use strict';

const PREVIEW_LENGTH = 512;
const COMPACT_OMITTED_COLUMNS = Object.freeze([
    'validator_signatures', 'publisher_attestations',
    'response_payload', 'payload', 'callback_params_json',
    'pairs_json', 'sigs_json', 'rounds_json'
]);

function markedPayloadPreview(value, length){
    if(value == null) return value;
    const preview = String(value);
    if(Number(length) <= preview.length) return preview;
    const candidate = preview.slice(0, PREVIEW_LENGTH - 3);
    const boundary = candidate.lastIndexOf('|');
    return `${boundary > 0 ? candidate.slice(0, boundary + 1) : candidate}...`;
}

function emptyStats(){
    return {
        counts: {
            sends: 0, destroys: 0, credits: 0, debits: 0, escrows: 0,
            actions: 0, airdrops: 0, emissions: 0, sections: 0, signers: 0, signatures: 0,
            issues: 0
        },
        totals: { sends: [], destroys: [], airdrops: [], credits: [], debits: [], escrows: [] }
    };
}

// Count and total every list an action can carry, in one statement.
const ACTION_STATS_QUERY = `SELECT 'sends' AS kind, t.tick, COUNT(*) AS row_count,
                            SUM(CAST(m.amount AS DECIMAL(65,18))) AS amount
                        FROM sends m LEFT JOIN index_tickers t ON (t.id=m.tick_id)
                        WHERE m.action_index=? GROUP BY t.tick
                    UNION ALL
                    SELECT 'destroys' AS kind, t.tick, COUNT(*) AS row_count,
                            SUM(CAST(m.amount AS DECIMAL(65,18))) AS amount
                        FROM destroys m LEFT JOIN index_tickers t ON (t.id=m.tick_id)
                        WHERE m.action_index=? GROUP BY t.tick
                    UNION ALL
                    SELECT 'credits' AS kind, t.tick, COUNT(*) AS row_count,
                            SUM(CAST(m.amount AS DECIMAL(65,18))) AS amount
                        FROM credits m LEFT JOIN index_tickers t ON (t.id=m.tick_id)
                        WHERE m.action_index=? GROUP BY t.tick
                    UNION ALL
                    SELECT 'debits' AS kind, t.tick, COUNT(*) AS row_count,
                            SUM(CAST(m.amount AS DECIMAL(65,18))) AS amount
                        FROM debits m LEFT JOIN index_tickers t ON (t.id=m.tick_id)
                        WHERE m.action_index=? GROUP BY t.tick
                    UNION ALL
                    SELECT 'escrows' AS kind, t.tick, COUNT(*) AS row_count,
                            SUM(CAST(m.amount AS DECIMAL(65,18))) AS amount
                        FROM escrows m LEFT JOIN index_tickers t ON (t.id=m.tick_id)
                        WHERE m.action_index=? GROUP BY t.tick
                    UNION ALL
                    SELECT 'actions', NULL, COUNT(*), NULL FROM actions m
                        WHERE m.tx_index=(SELECT tx_index FROM actions WHERE action_index=?)
                            AND m.action_index!=?
                    UNION ALL
                    SELECT 'airdrops', t.tick, COUNT(*),
                            SUM(CAST(m.amount AS DECIMAL(65,18)))
                        FROM airdrops m LEFT JOIN index_tickers t ON (t.id=m.tick_id)
                        WHERE m.action_index=? GROUP BY t.tick
                    UNION ALL
                    SELECT 'emissions', NULL, COUNT(*), NULL FROM contract_emissions m WHERE m.execution_index=?
                    UNION ALL
                    SELECT 'sections', NULL, COUNT(*), NULL FROM anchor_actions m WHERE m.action_index=?
                    UNION ALL
                    SELECT 'signers', NULL, COUNT(*), NULL FROM rollcall_signers m WHERE m.action_index=?
                    UNION ALL
                    SELECT 'signatures', NULL,
                        COALESCE(MAX(CASE WHEN JSON_VALID(m.validator_signatures)
                            THEN JSON_LENGTH(m.validator_signatures) ELSE 0 END), 0), NULL
                        FROM anchor_actions m WHERE m.action_index=?
                    UNION ALL
                    SELECT 'signatures', NULL,
                        COALESCE(MAX(CASE WHEN JSON_VALID(m.validator_signatures)
                            THEN JSON_LENGTH(m.validator_signatures) ELSE 0 END), 0), NULL
                        FROM attests m WHERE m.action_index=?
                    UNION ALL
                    SELECT 'signatures', NULL,
                        COALESCE(MAX(CASE WHEN JSON_VALID(m.sigs_json)
                            THEN JSON_LENGTH(m.sigs_json) ELSE 0 END), 0), NULL
                        FROM prices m WHERE m.action_index=?
                    UNION ALL
                    SELECT 'issues', NULL, COUNT(*), NULL FROM issues m WHERE m.action_index=?`;

// Describe each paged section of an action: its tables, columns, order and arguments.
function actionRowDefinitions(index){
    return {
            actions: {
                from: `actions m
                    LEFT JOIN index_actions ia ON (ia.id=m.action_id)`,
                where: `m.tx_index=(SELECT tx_index FROM actions WHERE action_index=?)
                    AND m.action_index!=?`,
                fields: 'm.action_index, ia.action',
                order: 'm.action_index ASC', args: [index, index]
            },
            airdrops: {
                from: `airdrops m
                    LEFT JOIN index_tickers t ON (t.id=m.tick_id)
                    LEFT JOIN index_memos mm ON (mm.id=m.memo_id)
                    LEFT JOIN index_statuses s ON (s.id=m.status_id)`,
                where: 'm.action_index=?',
                fields: 'm.list_action_index, t.tick, m.amount, mm.memo, s.status',
                order: 'm.list_action_index ASC', args: [index]
            },
            emissions: {
                from: 'contract_emissions m', where: 'm.execution_index=?',
                fields: 'm.position, m.emitted_action, m.action_index',
                order: 'm.position ASC', args: [index]
            },
            sections: {
                from: `anchor_actions m LEFT JOIN index_statuses s ON (s.id=m.status_id)`,
                where: 'm.action_index=?',
                fields: `m.section_index, m.chain, m.block_index, m.block_hash,
                    m.checkpoint_seq, m.snapshot_block, m.state_root, m.block_merkle_root,
                    s.status`,
                order: 'm.section_index ASC', args: [index]
            },
            signers: {
                from: 'rollcall_signers m', where: 'm.action_index=?',
                fields: 'm.pubkey, m.sig, m.block_index',
                order: 'm.pubkey ASC', args: [index]
            },
            issues: {
                from: `issues m
                    LEFT JOIN index_tickers t ON (t.id=m.tick_id)
                    LEFT JOIN index_addresses a ON (a.id=m.transfer_id)`,
                where: 'm.action_index=?',
                fields: 'a.address, t.tick',
                order: 't.tick ASC', args: [index]
            }
    };
}

class ActionPageReaders {
    async getActionPageStats(config, action_index){
        const rows = await this.doQuery(config, ACTION_STATS_QUERY,
            [action_index, action_index, action_index, action_index, action_index,
                action_index, action_index, action_index, action_index,
                action_index, action_index, action_index, action_index,
                action_index, action_index]);
        const stats = emptyStats();
        for(const row of (rows || [])){
            const kind = String(row.kind || '');
            if(!Object.prototype.hasOwnProperty.call(stats.counts, kind)) continue;
            stats.counts[kind] += Number(row.row_count) || 0;
            if(Number(row.row_count) > 0 && row.tick != null
                && Object.prototype.hasOwnProperty.call(stats.totals, kind))
                stats.totals[kind].push({ tick: row.tick, amount: String(row.amount ?? '0') });
        }
        return stats;
    }

    async getActionPayloadPreview(config, action_index){
        const rows = await this.doQuery(config, `SELECT
                    LEFT(t.data, ${PREVIEW_LENGTH}) AS tx_data_preview,
                    CHAR_LENGTH(t.data) AS tx_data_length
                FROM actions a
                    LEFT JOIN transactions t ON (t.tx_index=a.tx_index)
                WHERE a.action_index=? LIMIT 1`, [action_index]);
        if(!rows || !rows.length) return { tx_data_preview: null, tx_data_length: 0 };
        return {
            ...rows[0],
            tx_data_preview: markedPayloadPreview(rows[0].tx_data_preview, rows[0].tx_data_length)
        };
    }

    async getActionPayloadData(config, action_index){
        const rows = await this.doQuery(config, `SELECT t.data AS tx_data
                FROM actions a
                    LEFT JOIN transactions t ON (t.tx_index=a.tx_index)
                WHERE a.action_index=? LIMIT 1`, [action_index]);
        return rows && rows.length ? rows[0] : null;
    }

    compactActionQuery(query){
        let compact = query;
        for(const column of COMPACT_OMITTED_COLUMNS){
            const selected = new RegExp(`\\b[a-zA-Z_][a-zA-Z0-9_]*\\.${column}\\s*,`, 'g');
            compact = compact.replace(selected, `NULL AS ${column},`);
        }
        return compact;
    }

    async getCompactActionRowFields(config, action, action_index){
        const table = { SEND: 'sends', AIRDROP: 'airdrops', DESTROY: 'destroys' }[action];
        if(table){
            const rows = await this.doQuery(config, `SELECT
                        COUNT(*) AS leg_count,
                        COALESCE(SUM(CAST(m.amount AS DECIMAL(65,18))), 0) AS leg_total,
                        COUNT(DISTINCT m.tick_id) AS token_count
                    FROM ${table} m WHERE m.action_index=?
                    GROUP BY m.action_index`, [action_index]);
            const row = rows && rows[0] || {};
            const count = Number(row.leg_count) || 0;
            if(count < 2) return {};
            const mixed = Number(row.token_count) > 1;
            return {
                leg_count: count,
                ...(mixed ? {} : { leg_total: String(row.leg_total ?? '0') }),
                mixed_tokens: mixed
            };
        }
        if(action === 'BATCH'){
            const rows = await this.doQuery(config, `SELECT COUNT(*) AS member_count
                    FROM actions m
                    WHERE m.tx_index=(SELECT tx_index FROM actions WHERE action_index=?)
                        AND m.action_index!=?`, [action_index, action_index]);
            const count = Number(rows && rows[0] && rows[0].member_count) || 0;
            return count > 0 ? { member_count: count } : {};
        }
        return {};
    }

    async getCompactActionData(config, action_index){
        const data = await this.getActionData(config, action_index);
        const stats = { counts: data.counts, totals: data.totals };
        if(data.action !== 'BATCH') stats.counts.actions = 0;
        if(data.action !== 'AIRDROP') stats.counts.airdrops = 0;
        if(data.action !== 'EXECUTE') stats.counts.emissions = 0;
        if(data.action !== 'ANCHOR')
            stats.counts.sections = 0;
        if(!['ANCHOR', 'ATTEST', 'PRICE'].includes(data.action))
            stats.counts.signatures = 0;
        if(data.action !== 'ROLLCALL') stats.counts.signers = 0;
        if(data.action !== 'SWEEP') stats.counts.issues = 0;
        Object.assign(data, stats, await this.getActionPayloadPreview(config, action_index));
        return data;
    }

    async getActionRows(config){
        const sql = config.data.sql;
        const index = config.data.search;
        const type = config.data.query?.section || config.data.type;
        if(type === 'signatures'){
            const rows = await this.doQuery(config, `SELECT COALESCE(
                    (SELECT m.validator_signatures FROM anchor_actions m
                        WHERE m.action_index=? ORDER BY m.section_index ASC LIMIT 1),
                    (SELECT m.validator_signatures FROM attests m
                        WHERE m.action_index=? LIMIT 1),
                    (SELECT m.sigs_json FROM prices m WHERE m.action_index=? LIMIT 1)
                ) AS signatures`, [index, index, index]);
            let signatures = [];
            try {
                const value = rows && rows[0] ? rows[0].signatures : null;
                signatures = Array.isArray(value) ? value : JSON.parse(value || '[]');
            } catch(_){
                signatures = [];
            }
            if(!Array.isArray(signatures)) signatures = [];
            const offset = Number(sql.apiOffset) || 0;
            return [signatures.slice(offset, offset + sql.limit), null, signatures.length];
        }
        const definition = actionRowDefinitions(index)[type];
        if(!definition) return [[], null, 0];
        const count = `SELECT COUNT(*) AS total FROM ${definition.from} WHERE ${definition.where}`;
        const query = `SELECT ${definition.fields} FROM ${definition.from}
            WHERE ${definition.where} ORDER BY ${definition.order} LIMIT ${sql.limit}`;
        return [query, definition.args, [count, definition.args]];
    }

    async getActionRowsData(config){
        let [query, args, count] = await this.getActionRows(config);
        if(Array.isArray(query)) return { data: query, total: Number(count) || 0 };
        const offset = Number(config.data.sql.apiOffset) || 0;
        const queryArgs = [...(args || [])];
        if(offset > 0){
            query += ' OFFSET ?';
            queryArgs.push(offset);
        }
        const countQuery = Array.isArray(count) ? count[0] : count;
        const countArgs = Array.isArray(count) ? count[1] : args;
        const [rows, totals] = await Promise.all([
            query ? this.doQuery(config, query, queryArgs) : Promise.resolve([]),
            countQuery ? this.doQuery(config, countQuery, countArgs || []) : Promise.resolve([{ total: 0 }])
        ]);
        return { data: rows || [], total: Number(totals && totals[0] && totals[0].total) || 0 };
    }
}

module.exports = ActionPageReaders.prototype;
