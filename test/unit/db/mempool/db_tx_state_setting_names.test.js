// Copyright © 2025-2026 Dankest, LLC
// SPDX-License-Identifier: AGPL-3.0-or-later

const { expect } = require('chai');
const sinon = require('sinon');
const { ALLOWED_COINS, NETWORKS } = require('../../../../src/coins');
const { readNetworkTxState } = require('../../../../src/db/readers/entities/transactions/network_state.js');

const PREFIXES = { mainnet: '', testnet: 'T', regtest: 'R' };
// Every code a page can ask for: each coin on each network.
const CODES = NETWORKS.flatMap(network => ALLOWED_COINS.map(coin => PREFIXES[network] + coin));

// Give every code its own two addresses, so a mixed-up name reaches the wrong one.
function everyAddress(){
    const env = { UTXO_TRACKER_URL: 'http://tracker-shared.test' };
    for(const code of CODES){
        env['UTXO_TRACKER_URL_' + code] = `http://tracker-${code}.test`;
        env['ENCODER_STATUS_URL_' + code] = `http://encoder-${code}.test`;
    }
    return env;
}

// Read one code's state with a tracker that misses and an encoder that sees it waiting.
async function askedHosts(env, code, hash){
    const fetchStub = sinon.stub(global, 'fetch').callsFake(async (url, options) => {
        const status = JSON.parse(options.body).method === 'get_tx_status';
        return new Response(JSON.stringify({ result: status ? { status: 'mempool' } : null }));
    });
    const state = await readNetworkTxState({ configInfo: { env } }, { coin: code }, hash.repeat(64), 100);
    return { state, hosts: fetchStub.getCalls().map(call => new URL(call.args[0]).hostname) };
}

describe('getTxState reads each coin address by its full setting name', function () {
    afterEach(() => sinon.restore());

    it('covers three coins on three networks', function () {
        expect(CODES).to.have.members(['BTC', 'LTC', 'DOGE', 'TBTC', 'TLTC', 'TDOGE', 'RBTC', 'RLTC', 'RDOGE']);
    });

    for(const code of CODES){
        it(`asks the tracker named by UTXO_TRACKER_URL_${code}`, async function () {
            const { hosts } = await askedHosts(everyAddress(), code, '1');
            expect(hosts[0]).to.equal(`tracker-${code}.test`.toLowerCase());
        });

        it(`asks the encoder named by ENCODER_STATUS_URL_${code}`, async function () {
            const { state, hosts } = await askedHosts(everyAddress(), code, '2');
            expect(hosts[1]).to.equal(`encoder-${code}.test`.toLowerCase());
            expect(state).to.deep.equal({ state: 'unconfirmed' });
        });
    }

    it('falls back to the shared tracker and asks no encoder when a coin names neither', async function () {
        const { state, hosts } = await askedHosts({ UTXO_TRACKER_URL: 'http://tracker-shared.test' }, 'TDOGE', '3');
        expect(hosts).to.deep.equal(['tracker-shared.test']);
        expect(state).to.equal(null);
    });
});
