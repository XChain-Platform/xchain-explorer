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
 ********************************************************************/

'use strict';

const { expect } = require('chai');
const sinon = require('sinon');
const Database = require('../../../../src/db/index.js');
const DecoderConnector = require('../../../../src/connectors/decoder.js');
const ChangeDetector = require('../../../../src/ws/change_detector.js');

const ROW = { tx_hash: 'aa', source: 'addr', data: 'MINT|0|TICK|1', first_seen: 1 };

function endpointDb() {
    return Object.assign(Object.create(Database.prototype), {
        configInfo: { env: {} },
        decoderApiUrl: { TST: 'http://decoder.invalid' },
        decoderDb: {},
        parseCoinCode: async () => null,
        doDecoderQuery: sinon.stub().resolves([]),
        util: {
            isNull: value => value === null || value === undefined,
            isNumeric: value => Number.isFinite(Number(value)),
            isInteger: Number.isInteger
        }
    });
}

function apiConfig() {
    return {
        coin: 'TST',
        type: 'api',
        data: { search: '', type: '', sql: { limit: 100, apiOffset: 0 } }
    };
}

describe('mempool event cache handoff', function () {
    afterEach(function () {
        sinon.restore();
    });

    it('serves the emitted row from the refreshed cache', async function () {
        const db = endpointDb();
        const remote = sinon.stub(DecoderConnector.prototype, 'getmempool');
        remote.onFirstCall().resolves({ rows: [], total: 0, read_ok_at: Date.now() });
        remote.onSecondCall().resolves({ rows: [ROW], total: 1, read_ok_at: Date.now() });
        const detector = new ChangeDetector({ db });
        detector.trackCoin('TST');
        await detector.checkMempoolForCoin('TST');

        let refetch;
        detector.on('mempool_action', () => { refetch = db.getMempool(apiConfig()); });
        await detector.checkMempoolForCoin('TST');
        const [rows] = await refetch;

        expect(rows.map(value => value.tx_hash)).to.deep.equal(['aa']);
        expect(remote.callCount).to.equal(2);
    });
});
