/*********************************************************************
 *
 * Copyright (c) 2025-2026 Dankest, LLC
 * Based on XChain Platform by Dankest, LLC - https://dankest.llc
 *
 * SPDX-License-Identifier: AGPL-3.0-or-later
 *
 *********************************************************************
 * Proves the token detail route starts its independent surface reads
 * together without changing their response order or statement count.
 ********************************************************************/

'use strict';

const { expect, mockResults, makeDb, cfg } = require('../../core/db_data_methods.test/support/helpers.js');

const SURFACES = [
    ['getTokenProjects', 'projects'],
    ['getProjectRosterInfo', 'registry'],
    ['getTokenControllerBindings', 'controllers'],
    ['getTokenOpenPolls', 'open_polls'],
    ['getTokenLinkedFiles', 'linked_files']
];

function deferred(){
    let resolve;
    const promise = new Promise(done => { resolve = done; });
    return { promise, resolve };
}

function rowsFor(key, rowCount){
    return Array.from({ length: rowCount }, (_, index) => ({ key, index }));
}

function wireSurfaceReaders(db, rowCount, state){
    const executeQuery = async (config, sql) => {
        if(String(sql).includes('tokens t1')) return mockResults.tokenRow();
        state.active++;
        state.maxActive = Math.max(state.maxActive, state.active);
        state.started.push(sql);
        await state.release.promise;
        state.active--;
        return rowsFor(String(sql).substring(8), rowCount);
    };
    db.doQuery = async (...args) => {
        state.statements++;
        return executeQuery(...args);
    };
    for(const [method, key] of SURFACES){
        db[method] = async config => {
            const rows = await db.doQuery(config, 'surface:' + key);
            return key === 'registry' ? rows[0] : rows;
        };
    }
}

async function measureTokenRoute(rowCount){
    const db = makeDb();
    const state = { active: 0, maxActive: 0, started: [], statements: 0, release: deferred() };
    wireSurfaceReaders(db, rowCount, state);
    const response = db.getToken(cfg({ data: { method: 'getToken', search: 'XCHAIN' } }));
    await new Promise(resolve => setImmediate(resolve));
    state.release.resolve();
    const [data] = await response;
    return { data, state };
}

describe('Database#getToken surface concurrency', () => {
    it('keeps statement count flat while reading all five surfaces in one round', async () => {
        const small = await measureTokenRoute(5);
        const large = await measureTokenRoute(50);

        expect(small.state.statements).to.equal(6);
        expect(large.state.statements).to.equal(small.state.statements);
        expect(small.data.projects).to.have.length(5);
        expect(large.data.projects).to.have.length(50);
        expect(small.state.started).to.have.length(5);
        expect(large.state.started).to.have.length(5);
        expect(small.state.maxActive).to.equal(5);
        expect(large.state.maxActive).to.equal(5);
    });

    it('preserves surface values and response key order', async () => {
        const { data } = await measureTokenRoute(5);
        const keys = Object.keys(data).slice(-5);

        expect(keys).to.deep.equal(SURFACES.map(([, key]) => key));
        expect(data.projects).to.deep.equal(rowsFor('projects', 5));
        expect(data.registry).to.deep.equal(rowsFor('registry', 5)[0]);
        expect(data.controllers).to.deep.equal(rowsFor('controllers', 5));
        expect(data.open_polls).to.deep.equal(rowsFor('open_polls', 5));
        expect(data.linked_files).to.deep.equal(rowsFor('linked_files', 5));
    });
});
