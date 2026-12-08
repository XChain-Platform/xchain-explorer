/*********************************************************************
 *
 * Copyright © 2025–2026 Dankest, LLC
 * Based on XChain Platform by Dankest, LLC – https://dankest.llc
 *
 * SPDX-License-Identifier: AGPL-3.0-or-later
 *
 * This file is part of XChain Platform. Licensed under the GNU Affero
 * General Public License v3.0 or later; see LICENSE.md.
 *
 **********************************************************************
 * Pins the fixed statement counts and concurrent read stages used by the
 * address detail and holder list routes.
 */

'use strict';

const { expect, makeDb, cfg } = require('../../core/db_data_methods.test/support/helpers.js');

function deferred(){
    let resolve;
    const promise = new Promise((done) => { resolve = done; });
    return { promise, resolve };
}

function addressConfig(){
    return cfg({
        type: 'api',
        data: { method: 'getAddress', search: 'bc1qparallel', type: 'address' }
    });
}

async function runAddress(controllerCount){
    const db = makeDb();
    const gate = deferred();
    const started = new Set();
    let statements = 0;
    const readControllers = db.getAddressControllerBindings.bind(db);
    db.getAddressTrackerInfo = async () => {
        started.add('tracker');
        await gate.promise;
        return null;
    };
    db.getAddressControllerBindings = async (...args) => {
        started.add('controllers');
        return readControllers(...args);
    };
    db.doQuery = async (config, query) => {
        statements++;
        if(query.includes('block_index IS NOT NULL')) started.add('address-id');
        await gate.promise;
        if(query.includes('address_controllers')) return controllerRows(controllerCount);
        if(query.includes('MAX(block_index)')) return [{ max_index: 100 }];
        if(query.includes('block_index IS NOT NULL')) return [{ id: 19 }];
        if(query.includes('index_addresses')) return [{ id: 7 }];
        throw new Error('unexpected address query');
    };
    const response = db.getData(addressConfig());
    await new Promise((done) => setImmediate(done));
    expect([...started].sort()).to.deep.equal(['address-id', 'controllers', 'tracker']);
    gate.resolve();
    const [data, total] = await response;
    return { data, total, statements };
}

function controllerRows(count){
    return Array.from({ length: count }, (_, id) => ({
        action_class: 'CLASS_' + id,
        action_index: id + 1,
        contract_index: id + 100,
        is_unbind: 0,
        cooldown_blocks: 10,
        cooldown_end_block: null,
        block_index: 50,
        bound_by: null
    }));
}

function holderRows(count){
    return Array.from({ length: count }, (_, id) => ({
        address: 'address-' + id,
        amount: String(count - id),
        tick: 'GOLD',
        supply: '100000',
        decimals: 8,
        coin_price: '2'
    }));
}

function holderConfig(rowCount){
    return cfg({
        type: 'api',
        data: {
            method: 'getHolders',
            search: 'GOLD',
            type: 'token',
            query: { limit: rowCount }
        }
    });
}

async function runHolders(rowCount){
    const db = makeDb();
    const gate = deferred();
    let statements = 0;
    let active = 0;
    let maxActive = 0;
    db.getCanonicalTick = async (config, tick) => tick;
    db.resultCacheGeneration = async () => null;
    db.doQuery = async (config, query) => {
        statements++;
        if(query.includes('SELECT id FROM index_tickers')) return [{ id: 1 }];
        if(query.includes('information_schema.COLUMNS')) return [];
        active++;
        maxActive = Math.max(maxActive, active);
        await gate.promise;
        active--;
        if(query.includes('count(*) as total')) return [{ total: rowCount }];
        return holderRows(rowCount);
    };
    const response = db.getData(holderConfig(rowCount));
    await new Promise((done) => setImmediate(done));
    expect(active).to.equal(2);
    gate.resolve();
    const [data, total] = await response;
    return { data, total, statements, maxActive };
}

function registerAddressTests(){
    it('keeps the statement count fixed while starting all three reads together', async function () {
        const five = await runAddress(5);
        const fifty = await runAddress(50);
        expect(five.statements).to.equal(4);
        expect(fifty.statements).to.equal(five.statements);
        expect(five.data.controllers).to.have.lengthOf(5);
        expect(fifty.data.controllers).to.have.lengthOf(50);
        expect(five.data.info).to.deep.equal({ address: 'bc1qparallel', address_id: 19 });
        expect(five.total).to.equal(null);
    });
}

function registerHolderTests(){
    it('keeps four first-read statements at 5 and 50 rows while overlapping rows and count', async function () {
        const five = await runHolders(5);
        const fifty = await runHolders(50);
        expect(five.statements).to.equal(4);
        expect(fifty.statements).to.equal(five.statements);
        expect(five.maxActive).to.equal(2);
        expect(fifty.maxActive).to.equal(2);
        expect(five.data).to.have.lengthOf(5);
        expect(fifty.data).to.have.lengthOf(50);
        expect(five.total).to.equal(5);
        expect(fifty.total).to.equal(50);
    });
}

describe('address detail route read parallelism', registerAddressTests);
describe('holder list route read parallelism', registerHolderTests);
