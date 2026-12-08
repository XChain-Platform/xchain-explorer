// Copyright © 2025–2026 Dankest, LLC
// Based on XChain Platform by Dankest, LLC – https://dankest.llc
// SPDX-License-Identifier: AGPL-3.0-or-later

'use strict';

const assert = require('assert');
const sinon = require('sinon');

const HubDbSync = require('../../../../src/hub/hub_db_sync.js');
const { getLogger } = require('../../../../src/observability/index.js');
const { capabilitySnapshotKey } = require('../../../../src/hub/hub_db_sync/mirror_bounds.js');

function makeSync(judge) {
    const hubDb = { doQuery: sinon.stub().resolves([]) };
    const authoritativeDb = { verifyCapabilitySnapshotRow: sinon.stub().callsFake(judge) };
    const sync = new HubDbSync(hubDb, {
        hubUrl: 'http://hub.test', network: 'regtest', authoritativeDb,
    });
    sinon.stub(sync, 'httpGet').resolves({ proof: 'ok' });
    return { sync, authoritativeDb };
}

function proofRow(id, snapshotBlock, capability) {
    return {
        id,
        snapshot_block: snapshotBlock,
        capability,
        signing_pubkey: id.toString(16).padStart(64, '0'),
        amount: '25.00000000',
        source: 'validator/' + id,
    };
}

function stopRetry(sync) {
    if (sync._capabilityProofRetryTimer !== null) clearTimeout(sync._capabilityProofRetryTimer);
    sync._capabilityProofRetryTimer = null;
}

describe('capability snapshot proof retry summary @regression @tier1', function () {
    afterEach(function () { sinon.restore(); });

    it('summarizes held reasons and snapshot bounds without suppressing retry calls', async function () {
        const { sync, authoritativeDb } = makeSync(async row => ({
            verdict: 'held',
            reason: row.id === 2 ? 'HTTP 503' : 'HTTP 404',
        }));
        const rows = [
            proofRow(1, 700, 'cross_chain'),
            proofRow(2, 820, 'oracle_publish'),
            proofRow(3, 920, 'archive_publish'),
        ];
        for (const heldRow of rows)
            sync._capabilityProofHolds.set(capabilitySnapshotKey(heldRow), heldRow);
        const warn = sinon.stub(getLogger(), 'warn');

        await sync.retryHeldCapabilityRows();
        await sync.retryHeldCapabilityRows();
        stopRetry(sync);

        assert.strictEqual(authoritativeDb.verifyCapabilitySnapshotRow.callCount, 6,
            'logging must not suppress a row retry');
        const summary = 'Capability snapshot proof retry summary: held by reason ' +
            'HTTP 404=2, HTTP 503=1; snapshot_block lowest=700 highest=920';
        assert.deepStrictEqual(warn.args.map(args => args[0]), [summary, summary]);
    });
});
