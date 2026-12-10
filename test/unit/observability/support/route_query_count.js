'use strict';

const express = require('express');
const proxyquire = require('proxyquire');
const request = require('supertest');
const { applyServerTiming, instrumentPool } = require('../../../../src/observability/request_timing.js');
const { createConfigInfoStub, envView } = require('../../../fixtures/mock-config.js');

const XChainExplorer = proxyquire('../../../../src/XChainExplorer.js', {
    './config.js': { env: envView, '@noCallThru': true }
});
const ROUTES = new Set(['/BTC/api/blocks', '/BTC/api/tokens']);

function blockRows(count){
    return Array.from({ length: count }, (_, i) => ({
        block_index: 900 - i,
        block_time: 1700000000 - i
    }));
}

function tokenRows(count){
    return Array.from({ length: count }, (_, i) => ({
        id: i + 1,
        action_index: 1000 + i,
        block_index: 900 - i,
        timestamp: 1700000000 - i,
        tick: 'TOKEN' + i,
        supply: '1',
        max_supply: '100',
        max_mint: '1',
        decimals: 0,
        lock_max_supply: 0,
        lock_mint: 0,
        lock_mint_supply: 0,
        lock_max_mint: 0,
        lock_description: 0,
        lock_sleep: 0,
        lock_callback: 0
    }));
}

function rowsForStatement(sql, rowCount){
    if(/SELECT m\.tip,/.test(sql))
        return [{ tip: 1000, block_time: 1700000100, block_hash: null, actions_hash: null }];
    if(/count\(\*\) as total\s+FROM\s+blocks b1/i.test(sql))
        return [{ total: rowCount }];
    if(/SELECT\s+block_index,\s+block_time\s+FROM\s+blocks b1/i.test(sql))
        return blockRows(rowCount);
    if(/count\(\*\) as total\s+FROM\s+tokens m/i.test(sql))
        return [{ total: rowCount }];
    if(/FROM\s+tokens m/i.test(sql))
        return tokenRows(rowCount);
    return [];
}

function stubPool(rowCount, onStatement){
    const connection = {
        query: async (sql) => {
            onStatement();
            return rowsForStatement(sql, rowCount);
        },
        release: () => {}
    };
    return instrumentPool({ getConnection: async () => connection });
}

async function runRouteQueryCount(route, rowCount){
    if(!ROUTES.has(route)) throw new Error('Unsupported query-count route: ' + route);
    const configInfo = createConfigInfoStub();
    const app = express();
    applyServerTiming(app, { EXPLORER_SERVER_TIMING: '1' });
    const explorer = new XChainExplorer(app, configInfo);
    let poolStatementCount = 0;
    explorer.db.pools = {
        BTC: {
            config: { queryTimeout: 5000 },
            pool: stubPool(rowCount, () => { poolStatementCount++; })
        }
    };
    const response = await request(app).get(route);
    if(response.status !== 200) throw new Error('Route returned HTTP ' + response.status);
    return {
        statementCount: Number(response.headers['x-query-count']),
        poolStatementCount,
        serverTiming: response.headers['server-timing']
    };
}

module.exports = { runRouteQueryCount };
