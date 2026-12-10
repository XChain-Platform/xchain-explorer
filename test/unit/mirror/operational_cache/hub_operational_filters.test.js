'use strict';

// Copyright © 2025–2026 Dankest, LLC
// Based on XChain Platform by Dankest, LLC – https://dankest.llc
//
// SPDX-License-Identifier: AGPL-3.0-or-later
//
// This file is part of XChain Platform. Licensed under the GNU Affero
// General Public License v3.0 or later; see LICENSE.md. A commercial
// license (without AGPL source-disclosure terms) is available -
// contact legal@dankest.llc.

// getproposals and getreorghistory filters ride the hub RPC so a row older than
// the newest 500 is still found. The stubbed hub holds 600 rows with the wanted
// row the oldest, answers newest-first capped at the request limit, and applies
// whichever filters the request carries.

const { sinon, expect, loadCache } = require('../hub_operational_cache.test/support/helpers.js');

const TOTAL = 600;

function hubAnswering(table, filterKeys) {
    return async ({ params }) => {
        let rows = table;
        for (const [param, field] of filterKeys)
            if (params[param] !== undefined)
                rows = rows.filter(r => String(r[field]) === String(params[param]));
        return rows.slice(0, params.limit);
    };
}

function proposals() {
    return Array.from({ length: TOTAL }, (_, i) => ({
        proposal_id: 'p' + (TOTAL - i), status: 'open', parameter: 'GAS_PRICE'
    }));
}

function reorgs() {
    return Array.from({ length: TOTAL }, (_, i) => ({
        id: TOTAL - i, source_chain: i === TOTAL - 1 ? 'DOGE' : 'BTC',
        status: i === TOTAL - 1 ? 'confirmed' : 'pending', reorg_height: 1000 + (TOTAL - i)
    }));
}

function cacheOver(table, filterKeys) {
    const { cache, callStub } = loadCache({ callResult: [] });
    callStub.callsFake(async (data) => hubAnswering(table, filterKeys)(data));
    return { cache, callStub };
}

describe('hub operational filters reach the hub RPC', function () {
    afterEach(function () { sinon.restore(); });

    it('finds the oldest of 600 proposals by proposal_id', async function () {
        const { cache, callStub } = cacheOver(proposals(), [['proposal_id', 'proposal_id']]);
        const rows = await cache.getGovernanceProposals({ proposal_id: 'p1' });
        expect(rows.map(r => r.proposal_id)).to.deep.equal(['p1']);
        expect(callStub.firstCall.args[0].params.proposal_id).to.equal('p1');
    });

    it('finds the oldest of 600 reorgs by chain, status and numeric height', async function () {
        const { cache, callStub } = cacheOver(reorgs(), [
            ['chain', 'source_chain'], ['status', 'status'], ['reorg_height', 'reorg_height']
        ]);
        const byChain = await cache.getReorgHistory({ chain: 'DOGE' });
        expect(byChain.map(r => r.id)).to.deep.equal([1]);
        const byHeight = await cache.getReorgHistory({ reorg_height: '1001' });
        expect(byHeight.map(r => r.id)).to.deep.equal([1]);
        expect(callStub.secondCall.args[0].params.reorg_height).to.equal(1001);
        const byStatus = await cache.getReorgHistory({ chain: 'DOGE', status: 'confirmed' });
        expect(byStatus.map(r => r.id)).to.deep.equal([1]);
    });

    it('does not send a height the hub would reject', async function () {
        const { cache, callStub } = cacheOver(reorgs(), [['reorg_height', 'reorg_height']]);
        const rows = await cache.getReorgHistory({ reorg_height: '12abc' });
        expect(callStub.firstCall.args[0].params).to.not.have.property('reorg_height');
        expect(rows).to.deep.equal([]);
    });

    it('still narrows client-side when an older hub ignores the filters', async function () {
        const { cache, callStub } = loadCache({ callResult: reorgs().slice(0, 500) });
        const rows = await cache.getReorgHistory({ chain: 'BTC', reorg_height: '1600' });
        expect(rows.map(r => r.id)).to.deep.equal([600]);
        expect(callStub.callCount).to.equal(1);
    });

    it('issues one RPC per distinct filter combination, not per row', async function () {
        const { cache, callStub } = cacheOver(reorgs(), [
            ['chain', 'source_chain'], ['status', 'status'], ['reorg_height', 'reorg_height']
        ]);
        for (let i = 0; i < 3; i++) {
            await cache.getReorgHistory({ chain: 'BTC' });
            await cache.getReorgHistory({ chain: 'DOGE' });
            await cache.getReorgHistory({ chain: 'BTC', status: 'pending' });
        }
        expect(callStub.callCount).to.equal(3);
        const keys = callStub.getCalls().map(c => JSON.stringify(c.args[0].params));
        expect(new Set(keys).size).to.equal(3);
    });
});
