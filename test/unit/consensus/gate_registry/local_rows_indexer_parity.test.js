/*********************************************************************
 *
 * Copyright © 2025-2026 Dankest, LLC
 * Based on XChain Platform by Dankest, LLC - https://dankest.llc
 *
 * SPDX-License-Identifier: AGPL-3.0-or-later
 *
 * This file is part of XChain Platform. Licensed under the GNU Affero
 * General Public License v3.0 or later; see LICENSE.md. A commercial
 * license (without AGPL source-disclosure terms) is available -
 * contact legal@dankest.llc.
 *
 **********************************************************************
 *
 * Every explorer-local gate row equals the indexer row it mirrors.
 *
 * The local rows are hand-kept copies of indexer-only rows, so an indexer
 * height move that misses this copy leaves the explorer reading a boundary no
 * indexer records. Height rows compare whole against the indexer gate row of
 * the same key; the owner-withdraw row is a time-table flag day on the indexer
 * side and compares against its flag-time constants. The indexer is read from
 * the sibling checkout; absent or refused, the suite skips, and
 * XCHAIN_REQUIRE_SIBLINGS=1 turns that into a failure.
 *
 ********************************************************************/

'use strict';

const assert = require('assert');
const fs     = require('fs');
const path   = require('path');
const { siblingCheckout, skipOrFail } = require('../../../helpers/sibling_checkout.js');
const { registerLocalRows } = require('../../../../src/consensus/gate_registry/local_rows.js');

const REPO_ROOT    = path.join(__dirname, '..', '..', '..', '..');
const SIBLING_ROOT = process.env.XCHAIN_SIBLING_ROOT || path.join(REPO_ROOT, '..');
const PROTOCOL_CHANGES = path.join(SIBLING_ROOT, 'xchain-indexer', 'src', 'protocol_changes');
const VERDICT = siblingCheckout(__dirname, PROTOCOL_CHANGES);

// Local rows whose indexer twin is a time-table flag day, named by the
// flag_times.js constant prefix that carries its mainnet and testnet instants.
const TIME_TABLE_ROWS = {
    'owner_withdraw_opt_in.OWNER_WITHDRAW_OPT_IN': 'OWNER_WITHDRAW_OPT_IN',
};

// Every part file that queues gate rows, found by name so a new part joins the
// comparison without an edit here.
function gatePartFiles(dir) {
    return fs.readdirSync(dir)
        .filter((f) => /^(shared_rows_\d+|gates_\w+)\.js$/.test(f))
        .sort();
}

// Replay the indexer's queued gate rows into a key map, refusing a key queued twice.
function indexerGateRows(dir) {
    const shared = require(path.join(dir, 'shared_rows.js'));
    for (const f of gatePartFiles(dir)) require(path.join(dir, f));
    const rows = new Map();
    shared.registerRows({
        addGate(key, unit, value) {
            if (rows.has(key)) throw new Error('indexer queues ' + key + ' twice');
            rows.set(key, { unit, value });
        },
        setReadOverlay() {},
    }, {});
    return rows;
}

function explorerLocalRows() {
    const rows = [];
    registerLocalRows({ addGate(key, unit, value) { rows.push({ key, unit, value }); } });
    return rows;
}

describe('explorer-local gate rows match the indexer rows', function () {
    let indexerRows;

    before(function () {
        if (!skipOrFail(this, VERDICT, 'the local gate row indexer parity guard')) return;
        indexerRows = indexerGateRows(PROTOCOL_CHANGES);
    });

    it('registers every local height row with the indexer gate row value', function () {
        const heightRows = explorerLocalRows().filter((row) => !TIME_TABLE_ROWS[row.key]);
        assert.ok(heightRows.length > 0);
        for (const row of heightRows) {
            const twin = indexerRows.get(row.key);
            assert.ok(twin, row.key + ' is local to the explorer but absent from the indexer gate rows');
            assert.strictEqual(row.unit, twin.unit, row.key + ' unit');
            assert.deepStrictEqual(row.value, twin.value, row.key + ' differs from the indexer row');
        }
    });

    it('registers every local time row at the indexer flag-day instants', function () {
        const flagTimes = require(path.join(PROTOCOL_CHANGES, 'flag_times.js'));
        const timeRows = explorerLocalRows().filter((row) => TIME_TABLE_ROWS[row.key]);
        assert.strictEqual(timeRows.length, Object.keys(TIME_TABLE_ROWS).length);
        for (const row of timeRows) {
            const prefix = TIME_TABLE_ROWS[row.key];
            assert.strictEqual(row.unit, 'time', row.key + ' unit');
            for (const network of ['mainnet', 'testnet']) {
                const instant = flagTimes[prefix + '_' + network.toUpperCase() + '_TIME'];
                assert.strictEqual(typeof instant, 'number', prefix + ' ' + network + ' constant');
                assert.strictEqual(row.value[network], instant, row.key + ' ' + network);
            }
        }
    });
});
