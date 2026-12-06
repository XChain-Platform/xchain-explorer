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
 **********************************************************************/

'use strict';

const proxyquire = require('proxyquire');
const sinon = require('sinon');
const { expect } = require('chai');

describe('connection pool setup failure logging', function () {
    afterEach(function () {
        sinon.restore();
    });

    it('logs a rejected checkpoint-schema setup once without consuming the caller rejection', async function () {
        const logger = { error: sinon.stub() };
        const pool = { end: sinon.stub().resolves() };
        const connection = proxyquire('../../../src/db/connection.js', {
            mariadb: { createPool: sinon.stub().returns(pool) },
            '../observability': { getLogger: () => logger }
        });
        const failure = new Error('checkpoint schema probe failed');
        const db = Object.create(connection);
        Object.assign(db, {
            configInfo: {
                getConfig: sinon.stub().resolves({
                    BTC: {
                        mainnet: {
                            database: {
                                indexer: {
                                    db_host: '127.0.0.1', db_port: 3306,
                                    user: 'explorer', pass: 'test', name: 'indexer'
                                }
                            }
                        }
                    }
                })
            },
            util: { isNull: (value) => value === null || value === undefined },
            pools: {},
            decoderPools: {},
            endPools: sinon.stub().resolves(),
            assertCheckpointDbForServingCoins: sinon.stub().throws(failure)
        });

        let rejection;
        try {
            await db.setupConnectionPools();
        } catch(error) {
            rejection = error;
        }

        expect(rejection).to.equal(failure);
        expect(logger.error.calledOnceWithExactly('POOL_SETUP_FAILED', {
            coin: 'BTC',
            reason: failure.message
        })).to.equal(true);
    });
});
