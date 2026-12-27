/*
 * Copyright © 2025-2026 Dankest, LLC
 * SPDX-License-Identifier: AGPL-3.0-or-later
 */

'use strict';

const assert = require('node:assert/strict');
const { describe, it } = require('node:test');
const transferReaders = require('../../../../../src/db/readers/action_lists/transfers.js');
const addressReaders = require('../../../../../src/db/readers/entities/addresses.js');
const actionReaders = require('../../../../../src/db/readers/entities/actions.js');
const actionPageReaders = require('../../../../../src/db/readers/action_detail_io/action_page.js');
const { bulkActionReader } = require('../../../../../src/db/readers/action_detail_io/batches/query_batching.js');

function config(method, page = 1, limit = 50) {
    return {
        coin: 'BTC',
        type: 'api',
        data: {
            method,
            type: 'action',
            search: '150608',
            query: { page, limit },
            sql: {
                apiOffset: (page - 1) * limit,
                limit,
                order: 'DESC',
                where: { data: 'm.action_index=?', offset: '', offsetArgs: [] }
            }
        }
    };
}

describe('action page indexed list reads', function () {
    it('reads one indexed SEND leg window and counts rows, not actions', async function () {
        const db = {
            util: { isNull: value => value === null || value === undefined },
            doQuery: async () => [{ COLUMN_NAME: 'leg_ordinal' }]
        };
        const [query, args, count] = await transferReaders.getSends.call(db, config('getSends', 87));

        assert.match(query, /FROM\s+sends m/);
        assert.match(query, /ORDER BY m\.leg_ordinal ASC/);
        assert.match(query, /LIMIT 50/);
        assert.match(count, /count\(\*\) as total/);
        assert.doesNotMatch(count, /DISTINCT/);
        assert.deepEqual(args, ['150608']);
    });

    it('uses the legacy full SEND answer when leg_ordinal is unavailable', async function () {
        const db = {
            util: { isNull: value => value === null || value === undefined },
            doQuery: async () => []
        };
        const [query] = await transferReaders.getSends.call(db, config('getSends', 2));

        assert.doesNotMatch(query, /ORDER BY 0/);
        assert.doesNotMatch(query, /LIMIT 50/);
        assert.doesNotMatch(query, /OFFSET/);
    });

    for(const [method, table] of [
        ['getCredits', 'credits'],
        ['getDebits', 'debits'],
        ['getEscrows', 'escrows']
    ]){
        it(method + ' uses the table action_index range and a bounded page', async function () {
            const [query, args, count] = await addressReaders[method].call({}, config(method, 326));
            assert.match(query, new RegExp('FROM\\s+' + table + ' m'));
            assert.match(query, /WHERE m\.action_index=\?/);
            assert.match(query, /LIMIT 50/);
            assert.match(count, /count\(\*\) as total/);
            assert.equal(args, null);
        });
    }
});

describe('compact action response opt-in', function () {
    function db() {
        return {
            util: { isNull: value => value === null || value === undefined },
            getActionType: async () => 'SEND',
            getActionData: async () => ({ action_index: 7, sends: [{ amount: '1' }], tx_data: 'full' }),
            getCompactActionData: async () => ({
                action_index: 7,
                action: 'SEND',
                counts: { sends: 16299, credits: 16299, debits: 1, escrows: 0 },
                totals: { sends: [{ tick: 'TOK', amount: '16299' }] },
                tx_data_preview: 'SEND|0|TOK'
            })
        };
    }

    it('keeps the default action response on the full reader', async function () {
        const subject = db();
        const out = await actionReaders.getAction.call(subject, {
            data: { search: 7, query: {} }
        });
        assert.deepEqual(out, [{
            action_index: 7, sends: [{ amount: '1' }], tx_data: 'full'
        }]);
    });

    it('uses only the compact reader when view=summary', async function () {
        const subject = db();
        subject.getActionData = async () => { throw new Error('full reader must not run'); };
        const out = await actionReaders.getAction.call(subject, {
            data: { search: 7, query: { view: 'summary' } }
        });
        assert.equal(out[0].counts.sends, 16299);
        assert.equal(Object.hasOwn(out[0], 'sends'), false);
        assert.equal(Object.hasOwn(out[0], 'tx_data'), false);
    });
});

function registerCombinedReadCases() {
    it('computes a BATCH member count without loading its member rows', async function () {
        const subject = {
            doQuery: async (cfg, sql, args) => {
                assert.match(sql, /COUNT\(\*\) AS member_count/);
                assert.deepEqual(args, [150608, 150608]);
                return [{ member_count: 250 }];
            }
        };

        const fields = await actionPageReaders.getCompactActionRowFields.call(
            subject, {}, 'BATCH', 150608
        );

        assert.deepEqual(fields, { member_count: 250 });
    });

    it('keeps compact totals separated when the bulk reader combines two actions', async function () {
        const database = {
            doQuery: async (cfg, sql, args) => {
                assert.match(sql, /UNION ALL/);
                assert.doesNotMatch(sql, /action_index IN/);
                assert.deepEqual(args, [1, 101, 2, 202]);
                return [
                    { _action_batch_key: 1, leg_count: 2, leg_total: '3', token_count: 1 },
                    { _action_batch_key: 2, leg_count: 4, leg_total: '10', token_count: 1 }
                ];
            }
        };
        const reader = bulkActionReader(database, {}, 2, 2);

        const results = await Promise.all([
            actionPageReaders.getCompactActionRowFields.call(reader, {}, 'SEND', 101),
            actionPageReaders.getCompactActionRowFields.call(reader, {}, 'SEND', 202)
        ]);

        assert.deepEqual(results, [
            { leg_count: 2, leg_total: '3', mixed_tokens: false },
            { leg_count: 4, leg_total: '10', mixed_tokens: false }
        ]);
    });
}

function registerBoundedReadCases() {
    for(const recipients of [10, 16299]){
        it('uses one aggregate statement for ' + recipients + ' recipients', async function () {
            let statements = 0;
            const subject = {
                doQuery: async (cfg, sql, args) => {
                    statements += 1;
                    assert.match(sql, /FROM sends m/);
                    assert.equal(args.length, 15);
                    return [{ kind: 'sends', tick: 'TOK', row_count: recipients, amount: String(recipients) }];
                }
            };
            const stats = await actionPageReaders.getActionPageStats.call(subject, {}, 150608);
            assert.equal(statements, 1);
            assert.equal(stats.counts.sends, recipients);
        });
    }

    it('bounds nested BATCH, AIRDROP, emission, section and signature reads', async function () {
        const [query, args, count] = await actionPageReaders.getActionRows.call({}, config('getActionRows', 326));
        assert.deepEqual(query, []);
        assert.equal(args, null);
        assert.equal(count, 0);

        const batch = config('getActionRows', 326);
        batch.data.type = 'actions';
        const [batchQuery, batchArgs, batchCount] = await actionPageReaders.getActionRows.call({}, batch);
        assert.match(batchQuery, /LIMIT 50/);
        assert.match(batchQuery, /m\.tx_index=/);
        assert.deepEqual(batchArgs, ['150608', '150608']);
        assert.match(batchCount[0], /COUNT\(\*\) AS total/);

        const signatures = config('getActionRows');
        signatures.data.type = 'signatures';
        const [signatureQuery, signatureArgs] = await actionPageReaders.getActionRows.call({
            doQuery: async (cfg, sql, args) => {
                assert.match(sql, /anchor_actions/);
                assert.match(sql, /attests/);
                assert.match(sql, /prices/);
                assert.deepEqual(args, ['150608', '150608', '150608']);
                return [{ signatures: JSON.stringify([{ pubkey: 'pk', signature: 'sig' }]) }];
            }
        }, signatures);
        assert.deepEqual(signatureQuery, [{ pubkey: 'pk', signature: 'sig' }]);
        assert.equal(signatureArgs, null);

        const sweep = config('getActionRows', 326);
        sweep.data.type = 'issues';
        const [issueQuery, issueArgs, issueCount] = await actionPageReaders.getActionRows.call({}, sweep);
        assert.match(issueQuery, /FROM issues m/);
        assert.match(issueQuery, /LIMIT 50/);
        assert.deepEqual(issueArgs, ['150608']);
        assert.match(issueCount[0], /COUNT\(\*\) AS total/);
    });
}

function registerPayloadCases() {
    it('removes inline long payload columns from compact handler selects', function () {
        const query = `SELECT m.action_index, m.validator_signatures,
            m.payload, m.rounds_json, m.status_id FROM attests m WHERE m.action_index=?`;
        const compact = actionPageReaders.compactActionQuery.call({}, query);
        assert.doesNotMatch(compact, /m\.validator_signatures/);
        assert.doesNotMatch(compact, /m\.payload/);
        assert.doesNotMatch(compact, /m\.rounds_json/);
        assert.match(compact, /NULL AS validator_signatures/);
        assert.match(compact, /m\.status_id/);
    });

    it('cuts a compact payload at a field border and marks it as shortened', async function () {
        const subject = {
            doQuery: async () => [{
                tx_data_preview: 'SEND|1|TOK|12.345678901234567890|recipient|999999',
                tx_data_length: 900
            }]
        };

        const preview = await actionPageReaders.getActionPayloadPreview.call(subject, {}, 7);

        assert.equal(preview.tx_data_preview, 'SEND|1|TOK|12.345678901234567890|recipient|...');
        assert.equal(preview.tx_data_length, 900);
    });

    it('does not emit zero-value aggregate rows for empty sections', async function () {
        const subject = {
            doQuery: async () => [
                { kind: 'sends', tick: 'TOK', row_count: 2, amount: '3.000000000000000000' },
                { kind: 'escrows', tick: null, row_count: 0, amount: null }
            ]
        };

        const stats = await actionPageReaders.getActionPageStats.call(subject, {}, 7);

        assert.deepEqual(stats.totals.sends, [{ tick: 'TOK', amount: '3.000000000000000000' }]);
        assert.deepEqual(stats.totals.escrows, []);
    });
}

describe('action page scale invariants', function () {
    for(const [action, table, count] of [
        ['SEND', 'sends', 8050],
        ['AIRDROP', 'airdrops', 37],
        ['DESTROY', 'destroys', 12]
    ]){
        it('computes compact ' + action + ' row markers with one aggregate read', async function () {
            let statements = 0;
            const subject = {
                doQuery: async (cfg, sql, args) => {
                    statements += 1;
                    assert.match(sql, new RegExp('FROM\\s+' + table + '\\s+m'));
                    assert.match(sql, /GROUP BY m\.action_index/);
                    assert.deepEqual(args, [150608]);
                    return [{ leg_count: count, leg_total: '27542169.208878180000000000', token_count: 1 }];
                }
            };

            const fields = await actionPageReaders.getCompactActionRowFields.call(
                subject, {}, action, 150608
            );

            assert.equal(statements, 1);
            assert.deepEqual(fields, {
                leg_count: count,
                leg_total: '27542169.208878180000000000',
                mixed_tokens: false
            });
        });
    }

    registerCombinedReadCases();

    registerBoundedReadCases();

    registerPayloadCases();
});
