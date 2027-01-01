'use strict';

// Copyright © 2025-2026 Dankest, LLC
// Based on XChain Platform by Dankest, LLC - https://dankest.llc
//
// SPDX-License-Identifier: AGPL-3.0-or-later
//
// This file is part of XChain Platform. Licensed under the GNU Affero
// General Public License v3.0 or later; see LICENSE.md. A commercial
// license (without AGPL source-disclosure terms) is available -
// contact legal@dankest.llc.

const assert = require('assert');
const { UNARMED } = require('../../../../src/consensus/gate_registry/core.js');
const { registerLocalRows } = require('../../../../src/consensus/gate_registry/local_rows.js');

const EXPECTED_ROWS = [
    {
        key: 'list_head_follows_edit_chain.LIST_HEAD_FOLLOWS_EDIT_CHAIN',
        unit: 'height',
        value: { mainnet: 0, 'BTC:testnet': 155001, 'LTC:testnet': 4906040,
            'DOGE:testnet': 67962387, testnet: UNARMED, regtest: 0 },
    },
    {
        key: 'ownership_escrow_holder_activation.OWNERSHIP_ESCROW_HOLDER_ACTIVATION',
        unit: 'height',
        value: { mainnet: UNARMED, 'BTC:mainnet': 982272, 'LTC:mainnet': 3238988, 'DOGE:mainnet': 6520420,
            testnet: UNARMED, 'BTC:testnet': 169121, 'LTC:testnet': 5206175, 'DOGE:testnet': 68219171,
            regtest: 0 },
    },
    {
        key: 'anchor_activation.ANCHOR_ACTIVATION',
        unit: 'height',
        value: { mainnet: 6360000, testnet: 67858600, regtest: 0 },
    },
    {
        key: 'owner_withdraw_opt_in.OWNER_WITHDRAW_OPT_IN',
        unit: 'time',
        value: { mainnet: 0, testnet: 1790492400, regtest: 0 },
    },
    {
        key: 'dispenser_delay_protocol_time_activation.DISPENSER_DELAY_PROTOCOL_TIME_ACTIVATION',
        unit: 'height',
        value: {
            mainnet: 0,
            'BTC:testnet': 156230,
            'LTC:testnet': 4912984,
            'DOGE:testnet': 67989993,
            testnet: UNARMED,
            regtest: 0,
        },
    },
    {
        key: 'bridge_revive_admission.BRIDGE_REVIVE_ADMISSION_ACTIVATION',
        unit: 'height',
        value: {
            mainnet: 981500,
            'BTC:mainnet': 981500,
            'LTC:mainnet': 3235500,
            'DOGE:mainnet': 6512500,
            'BTC:testnet': 166300,
            'LTC:testnet': 5162100,
            'DOGE:testnet': 68166900,
            testnet: UNARMED,
            regtest: 0,
        },
    },
];

function createStubRegistry() {
    const keys = new Set();
    const rows = [];

    return {
        rows,
        addGate(key, unit, value) {
            if (keys.has(key)) throw new Error('duplicate key ' + key);
            keys.add(key);
            rows.push({ key, unit, value });
        },
    };
}

describe('local gate registry rows', function () {
    it('registers every local row once with complete network tables', function () {
        const registry = createStubRegistry();

        registerLocalRows(registry);

        assert.deepStrictEqual(registry.rows, EXPECTED_ROWS);
        for (const row of registry.rows) {
            for (const network of ['mainnet', 'regtest', 'testnet'])
                assert.ok(Object.prototype.hasOwnProperty.call(row.value, network));
        }
    });

    it('refuses to register any local row twice', function () {
        const registry = createStubRegistry();

        registerLocalRows(registry);

        assert.throws(() => registerLocalRows(registry), /duplicate key/);
        assert.deepStrictEqual(registry.rows, EXPECTED_ROWS);
    });
});
