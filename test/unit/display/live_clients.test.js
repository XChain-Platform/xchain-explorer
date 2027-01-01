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
 * XChain Explorer - live connections while a display-only copy is not healthy
 *
 ********************************************************************/

'use strict';

const http          = require('http');
const { once }      = require('events');
const { WebSocket } = require('ws');
const { expect }    = require('chai');
const { startWebsockets } = require('../../../src/http/api_boot/websocket.js');

describe('live connections of a display-only copy', function () {
    let server, runtime;
    afterEach(async function () {
        runtime.changeDetector.stop();
        runtime.wsServer.stop();
        await new Promise((resolve) => { server.close(resolve); server.closeAllConnections(); });
    });

    async function start(dataAge){
        server = http.createServer();
        runtime = {};
        const explorer = { db: { pools: {}, checkReorgAndInvalidate: async () => {} } };
        if(dataAge) explorer.dataAge = dataAge;
        startWebsockets({ configInfo: { env: {} }, explorer, httpServer: server, httpsServer: null, runtime });
        await new Promise((resolve) => server.listen(0, '127.0.0.1', resolve));
        return () => new WebSocket('ws://127.0.0.1:' + server.address().port + '/BTC/api/websocket');
    }

    it('are closed with 1013 and refused with 503 while unhealthy, then accepted again', async function () {
        const dataAge = { healthy: true, health(){ return { healthy: this.healthy, fields: {} }; } };
        const connect = await start(dataAge);
        const client = connect();
        await once(client, 'open');

        dataAge.healthy = false;
        dataAge.whileUnhealthy();
        const [code] = await once(client, 'close');
        expect(code).to.equal(1013);

        const [error] = await once(connect(), 'error');
        expect(error.message).to.include('503');

        dataAge.healthy = true;
        const again = connect();
        await once(again, 'open');
    });

    it('are accepted as before where the setting is off', async function () {
        const client = (await start(null))();
        await once(client, 'open');
        expect(runtime.wsServer.isServing).to.equal(null);
    });
});
