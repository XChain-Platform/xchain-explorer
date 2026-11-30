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

const EventEmitter    = require('events');
const sinon           = require('sinon');
const { expect }      = require('chai');
const WebSocketServer = require('../../../../src/ws/websocket_server.js');
const Broadcaster     = require('../../../../src/ws/broadcaster.js');

function setup() {
    const detector = new EventEmitter();
    detector.liveActionMark = () => 7n;
    const server = new WebSocketServer({ explorer: { db: {} }, broadcaster: null });
    server.broadcaster = new Broadcaster({ wsServer: server, changeDetector: detector });
    sinon.stub(server, 'handleCatchUp');
    const client = {
        id: 1, coin: 'BTC', chain: 'BTC', network: 'mainnet',
        ws: { readyState: 1, bufferedAmount: 0, send: sinon.spy() },
        subscriptions: new Set(), snapshotInProgress: false, catchUpInProgress: false
    };
    server.clients.set(client.id, client);
    return { server, client };
}

function frameTypes(client) {
    return client.ws.send.getCalls().map(call => JSON.parse(call.args[0]).type);
}

describe('mid-row unsubscribe and resubscribe', function () {
    afterEach(() => sinon.restore());

    it('delivers the remaining lifecycle frames after the key rejoins', function () {
        const { server, client } = setup();
        const broadcaster = server.broadcaster;
        broadcaster.onActionRowStart('BTC', { action_index: 7n });

        server.handleSubscribe(client, {
            channels: ['actions'], params: { since_action_index: '6' }
        });
        const row = broadcaster._actionRows.get('BTC');
        expect(row.joined.has('1|BTC:actions')).to.equal(true);

        server.handleUnsubscribe(client, { channels: ['actions'] });
        expect(row.joined.has('1|BTC:actions')).to.equal(false);
        server.handleSubscribe(client, { channels: ['actions'] });

        broadcaster.onLifecycleEvent('BTC', { type: 'ORDER_MATCH', data: {} });
        broadcaster.onLifecycleEvent('BTC', { type: 'COINPAY_REQUIRED', data: {} });

        expect(frameTypes(client).filter(type =>
            type === 'ORDER_MATCH' || type === 'COINPAY_REQUIRED'
        )).to.deep.equal(['ORDER_MATCH', 'COINPAY_REQUIRED']);
    });
});
