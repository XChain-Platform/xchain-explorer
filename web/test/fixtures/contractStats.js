// Copyright © 2025–2026 Dankest, LLC
// Based on XChain Platform by Dankest, LLC – https://dankest.llc
//
// SPDX-License-Identifier: AGPL-3.0-or-later
//
// This file is part of XChain Platform. Licensed under the GNU Affero
// General Public License v3.0 or later; see LICENSE.md. A commercial
// license (without AGPL source-disclosure terms) is available -
// contact legal@dankest.llc.

const TIP_TIME = 1764900000;
const DAY = 86400;
const PLAYGROUND_HASH = '2bcdd9d40000000000000000000000000000000000000000000000000005c1ba';
const UNNAMED_HASH = '54a066a1000000000000000000000000000000000000000000000000006d597a';
const POINTS_HASH = 'dbd4f3942543a915bbd47b6baa5aff889e7a195c60b9d462709077c7c11d45f9';
const NFT_LOAN_HASH = '6d7026cd000000000000000000000000000000000000000000000000003bdda9';
const COUNTER_HASH = 'c01dc01d00000000000000000000000000000000000000000000000000000000';
const FIRST_SOURCE = 'ndNNBSVgGU4kq2Wm8YtXbz5PcV7nLRacsnH';

function sourceFor(rank) {
    return `ncauxA${String(rank).padStart(22, '0')}rMfCxD`;
}

function newestRows(entries) {
    return entries.map(([contractIndex, name, version, blockIndex, days], index) => ({
        rank: index + 1,
        contract_index: contractIndex,
        name,
        version,
        source: index === 0 && contractIndex === 6441 ? FIRST_SOURCE : sourceFor(index + 1),
        block_index: blockIndex,
        block_time: TIP_TIME - (days * DAY),
        status: 'valid',
    }));
}

function mostUsedRows(entries) {
    return entries.map(([contractIndex, name, calls, callers, days, lastBlock], index) => ({
        rank: index + 1,
        contract_index: contractIndex,
        name,
        calls,
        callers,
        last_block: lastBlock,
        last_time: TIP_TIME - (days * DAY),
    }));
}

function templateRows(entries) {
    return entries.map(([codeHash, name, deploys, cooldownBlocks], index) => ({
        rank: index + 1,
        code_hash: codeHash,
        name,
        deploys,
        cooldown_blocks: cooldownBlocks,
    }));
}

function dogecoinBody() {
    return {
        tipBlock: 68100000,
        contractsTotal: 20,
        validTotal: 14,
        byStatus: [
            { status: 'valid', count: 14 },
            { status: 'invalid: insufficient fee (native coin output required)', count: 6 },
        ],
        deployers: 3,
        codeHashes: 13,
        deploys: { d7: 0, d30: 1, newest_time: TIP_TIME - (17 * DAY) },
        features: { cooldown: 7, owner_withdraw: 3, stake_rows: 4 },
        newest: newestRows([
            [6441, 'QAEdge', '1.0.0', 68077502, 17],
            [5462, 'Race Night MVP', '1.1.0', 68000323, 51],
            [5452, 'Race Night MVP', '1.0.0', 68000247, 51],
            [4636, 'PointsVault', '1.0.0', 67978490, 59],
            [4620, 'RoyaltyGuard', '1.0.0', 67978418, 59],
        ]),
        mostUsed: mostUsedRows([
            [5462, 'Race Night MVP', 9, 1, 51, 68000330],
            [5452, 'Race Night MVP', 8, 1, 51, 68000254],
            [4620, 'RoyaltyGuard', 7, 1, 59, 67978425],
            [6441, 'QAEdge', 6, 2, 10, 68090000],
            [4636, 'PointsVault', 6, 1, 59, 67978497],
        ]),
        recentCalls: {
            calls: 6,
            contracts: 1,
            top: { contract_index: 6441, name: 'QAEdge', calls: 6 },
        },
        templates: templateRows([
            [UNNAMED_HASH, null, 4, 6],
            [PLAYGROUND_HASH, 'Playground Log', 3, null],
            [POINTS_HASH, 'PointsVault', 2, null],
            [NFT_LOAN_HASH, 'XChain NFT Loan', 2, null],
        ]),
    };
}

function bitcoinBody() {
    return {
        tipBlock: 4550000,
        contractsTotal: 18,
        validTotal: 14,
        byStatus: [
            { status: 'valid', count: 14 },
            { status: 'invalid: insufficient funds (GAS)', count: 1 },
            { status: 'invalid: CONTRACT_MANIFEST (meta required)', count: 1 },
            { status: 'pending: CODE_HASH (awaiting chunks)', count: 1 },
            { status: 'invalid: CODE_HASH (no chunks)', count: 1 },
        ],
        deployers: 6,
        codeHashes: 15,
        deploys: { d7: 0, d30: 1, newest_time: TIP_TIME - (10 * DAY) },
        features: { cooldown: 0, owner_withdraw: 14, stake_rows: 0 },
        newest: newestRows([
            [219, 'Bridge Ledger', '1.2.0', 4549900, 10],
            [218, 'Market Guard', '1.0.0', 4549800, 20],
            [217, null, '1.0.0', 4549700, 30],
            [216, 'Playground Log', '1.0.0', 4549600, 40],
            [215, null, '1.0.0', 4549500, 50],
        ]),
        mostUsed: mostUsedRows([
            [215, null, 36, 7, 3, 4549990],
            [214, 'Bridge Ledger', 18, 4, 12, 4549000],
            [213, 'Market Guard', 12, 3, 18, 4548000],
            [212, null, 5, 2, 24, 4547000],
            [211, 'Playground Log', 2, 1, 30, 4546000],
        ]),
        recentCalls: { calls: 0, contracts: 0, top: null },
        templates: templateRows([
            [PLAYGROUND_HASH, null, 2, null],
        ]),
    };
}

function litecoinBody() {
    return {
        tipBlock: 3910000,
        contractsTotal: 3,
        validTotal: 3,
        byStatus: [{ status: 'valid', count: 3 }],
        deployers: 1,
        codeHashes: 2,
        deploys: { d7: 0, d30: 0, newest_time: TIP_TIME - (80 * DAY) },
        features: { cooldown: 0, owner_withdraw: 0, stake_rows: 2 },
        newest: newestRows([
            [93, 'Counter', '1.0.0', 3909000, 80],
            [92, 'Stake Rows', '1.0.0', 3908000, 90],
            [91, null, '1.0.0', 3907000, 100],
        ]),
        mostUsed: [],
        recentCalls: { calls: 0, contracts: 0, top: null },
        templates: templateRows([
            [COUNTER_HASH, 'Counter', 2, null],
        ]),
    };
}

const BUILDERS = Object.freeze({
    TBTC: bitcoinBody,
    TLTC: litecoinBody,
    TDOGE: dogecoinBody,
});

export function contractStatsBody(coin, { rows = 5 } = {}) {
    const build = BUILDERS[coin];
    if (!build) throw new RangeError(`Unsupported testnet coin: ${coin}`);
    if (!Number.isInteger(rows) || rows < 0) {
        throw new RangeError('rows must be a non-negative integer');
    }

    const body = build();
    return {
        coin,
        tip: { block: body.tipBlock, time: TIP_TIME },
        window: { days: 30, from_time: TIP_TIME - (30 * DAY), to_time: TIP_TIME },
        contracts_total: body.contractsTotal,
        valid_total: body.validTotal,
        by_status: body.byStatus,
        deployers: body.deployers,
        code_hashes: body.codeHashes,
        deploys: body.deploys,
        features: body.features,
        newest: body.newest.slice(0, rows),
        most_used: body.mostUsed.slice(0, rows),
        recent_calls: body.recentCalls,
        templates: body.templates.slice(0, rows),
    };
}
