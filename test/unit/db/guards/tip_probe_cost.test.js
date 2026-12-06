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
 * Keep the request tip probe bounded and preserve its reorg identity.
 ********************************************************************/

'use strict';

const proxyquire = require('proxyquire');
const { expect } = require('chai');
const {
    attachBlockIdentities,
    TRANSACTION_HASHES_SQL,
    TRANSACTION_IDS_SQL
} = require('../../../../src/db/connection/block_identity.js');

function blockRow(blockHash = 'block-a'){
    return { tip: 100, block_time: 1234, block_hash: blockHash, actions_hash: 'actions-a' };
}

function transactionDb(state){
    return {
        statements: [],
        async doQuery(config, sql){
            this.statements.push(sql);
            if(sql === TRANSACTION_IDS_SQL)
                return state.transactions.map((tx, tx_index) => ({ block_index: 100, tx_index, tx_hash_id: tx.id }));
            return state.transactions.map((tx, tx_index) => ({
                block_index: 100, tx_index, tx_hash_id: tx.id, tx_hash: tx.hash
            }));
        }
    };
}

async function requestCounts(rowCount){
    let configReads = 0;
    let routeReads = 0;
    const Explorer = proxyquire('../../../../src/XChainExplorer.js', {
        './explorer/request/index.js': {
            runRequest: async (explorer, req, res, host) => {
                configReads++;
                routeReads++;
                host.afterResolve({ cfg: { type: 'api', file: null, data: { method: 'getBlocks' } } });
            }
        }
    });
    const db = {
        pools: { BTC: {} },
        statements: 0,
        async doQuery(){ this.statements++; return [{ tip: 100 }]; },
        async resultCacheGeneration(config){ return this.doQuery(config); }
    };
    const fake = {
        db,
        tipFlights: new Map(),
        observeCoinTip: Explorer.prototype.observeCoinTip,
        answerActionNotYetIndexed: async () => false,
        answerUnmatchedApiPath: Explorer.prototype.answerUnmatchedApiPath,
        util: { isNull: (value) => value === null || value === undefined },
        applyThemeSelection(){}
    };
    const requests = Array.from({ length: rowCount }, () =>
        Explorer.prototype.processRequest.call(fake, { path: '/BTC/api/blocks' }, {}));
    await Promise.all(requests);
    return { statements: db.statements, configReads, routeReads };
}

async function notFoundResponse(path){
    const htmlBody = '<!DOCTYPE html><title>not found</title>';
    const Explorer = proxyquire('../../../../src/XChainExplorer.js', {
        './explorer/request/index.js': {
            runRequest: async (explorer, req, res, host) => {
                const requestState = { cfg: { type: 'api', file: null, data: { method: null } } };
                if(host.afterResolve(requestState)) return;
                res.set('Content-Type', 'text/html; charset=utf-8');
                res.status(404).send(htmlBody);
            }
        }
    });
    const response = { status: 200, type: null, body: null };
    const res = {
        set(name, value){ if(String(name).toLowerCase() === 'content-type') response.type = value; return this; },
        status(code){ response.status = code; return this; },
        send(body){ response.body = body; return this; }
    };
    const fake = {
        observeCoinTip: async () => {},
        answerActionNotYetIndexed: async () => false,
        answerUnmatchedApiPath: Explorer.prototype.answerUnmatchedApiPath,
        applyThemeSelection(){},
        util: { isNull: (value) => value === null || value === undefined }
    };
    await Explorer.prototype.processRequest.call(fake, { path }, res);
    return { response, htmlBody };
}

describe('tip identity query cost', function () {
    it('uses compact transaction ids until the observed block changes', async function () {
        const state = { transactions: [{ id: 11, hash: 'tx-a' }, { id: 12, hash: 'tx-b' }] };
        const db = transactionDb(state);
        const first = blockRow();
        await attachBlockIdentities(db, { coin: 'BTC' }, [first]);
        expect(db.statements).to.deep.equal([TRANSACTION_HASHES_SQL]);

        db.statements = [];
        const unchanged = blockRow();
        await attachBlockIdentities(db, { coin: 'BTC' }, [unchanged]);
        expect(db.statements).to.deep.equal([TRANSACTION_IDS_SQL]);
        expect(unchanged.block_identity).to.equal(first.block_identity);
    });

    it('reads the hashes and changes identity for a same-height replacement', async function () {
        const state = { transactions: [{ id: 11, hash: 'tx-a' }] };
        const db = transactionDb(state);
        const before = blockRow();
        await attachBlockIdentities(db, { coin: 'BTC' }, [before]);

        db.statements = [];
        state.transactions = [{ id: 21, hash: 'tx-reorg' }];
        const after = blockRow('block-reorg');
        await attachBlockIdentities(db, { coin: 'BTC' }, [after]);
        expect(db.statements).to.deep.equal([TRANSACTION_HASHES_SQL]);
        expect(after.block_identity).to.not.equal(before.block_identity);
    });

    it('uses one bulk read per table when only the transaction list changes', async function () {
        const state = { transactions: [{ id: 11, hash: 'tx-a' }] };
        const db = transactionDb(state);
        const before = blockRow();
        await attachBlockIdentities(db, { coin: 'BTC' }, [before]);

        db.statements = [];
        state.transactions = [{ id: 21, hash: 'tx-reorg' }];
        const after = blockRow();
        await attachBlockIdentities(db, { coin: 'BTC' }, [after]);
        expect(db.statements[0]).to.equal(TRANSACTION_IDS_SQL);
        expect(db.statements[1]).to.include('FROM index_transactions WHERE id IN');
        expect(db.statements).to.have.length(2);
        expect(after.block_identity).to.not.equal(before.block_identity);
    });
});

describe('request tip single flight', function () {
    it('keeps statement and route work constant per request at 5 and 50 rows', async function () {
        const five = await requestCounts(5);
        const fifty = await requestCounts(50);
        expect([five.statements, fifty.statements]).to.deep.equal([1, 1]);
        expect([five.configReads, fifty.configReads]).to.deep.equal([5, 50]);
        expect([five.routeReads, fifty.routeReads]).to.deep.equal([5, 50]);
    });
});

describe('API path 404 response parity', function () {
    it('keeps API roots as the established HTML 404 and unmatched endpoints as JSON', async function () {
        for(const path of ['/BTC/api', '/BTC/api/']){
            const { response, htmlBody } = await notFoundResponse(path);
            expect(response.status, path).to.equal(404);
            expect(response.type, path).to.equal('text/html; charset=utf-8');
            expect(response.body, path).to.equal(htmlBody);
        }

        const { response } = await notFoundResponse('/BTC/api/nonexistent');
        expect(response.status).to.equal(404);
        expect(response.type).to.equal('application/json; charset=utf-8');
        expect(response.body).to.equal('{"error":"The requested resource was not found.","code":"NOT_FOUND"}');
    });
});
