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
 * Explorer-owned activation rows that are not part of the shared gate block.
 *
 ********************************************************************/

'use strict';

const { UNARMED } = require('./core.js');

// Register the DOGE height where the current ANCHOR wire set begins. Mainnet
// and testnet retain older anchor history, while regtest starts from genesis.
// OWNER_WITHDRAW_OPT_IN mirrors the indexer's time-table row of the same name
// (the ProtocolChanges time table no consumer twins): a contract whose DEPLOY
// block time is at or after the instant may be withdrawn from by its owner only
// when its meta declares ownerWithdraw: true. The regtest entry is the genesis
// default; src/contract/owner_withdraw.js applies the venue's
// OWNER_WITHDRAW_OPT_IN_REGTEST_TIME override the way the indexer does.
function registerLocalRows(registry) {
    // Follow nested list edits at the same heights as the indexer.
    registry.addGate('list_head_follows_edit_chain.LIST_HEAD_FOLLOWS_EDIT_CHAIN', 'height', {
        mainnet: 0, 'BTC:testnet': 155001, 'LTC:testnet': 4906040,
        'DOGE:testnet': 67962387, testnet: UNARMED, regtest: 0,
    });
    // Match settlement's ownership-holder rule from its activation block.
    registry.addGate('ownership_escrow_holder_activation.OWNERSHIP_ESCROW_HOLDER_ACTIVATION', 'height', {
        mainnet: UNARMED, 'BTC:mainnet': 982272, 'LTC:mainnet': 3238988, 'DOGE:mainnet': 6520420,
        testnet: UNARMED, 'BTC:testnet': 169121, 'LTC:testnet': 5206175, 'DOGE:testnet': 68219171,
        regtest: 0,
    });
    registry.addGate('anchor_activation.ANCHOR_ACTIVATION', 'height', {
        mainnet: 6360000,
        testnet: 67858600,
        regtest: 0,
    });
    registry.addGate('owner_withdraw_opt_in.OWNER_WITHDRAW_OPT_IN', 'time', {
        mainnet: 0,
        testnet: 1790492400,
        regtest: 0,
    });
    registry.addGate('dispenser_delay_protocol_time_activation.DISPENSER_DELAY_PROTOCOL_TIME_ACTIVATION', 'height', {
        mainnet: 0,
        'BTC:testnet': 156230,
        'LTC:testnet': 4912984,
        'DOGE:testnet': 67989993,
        testnet: UNARMED,
        regtest: 0,
    });
    // Carry the signed admission map when a higher-generation bridge transfer revives.
    // Mainnet arms at BTC 981500 for 1.0.2 with the indexer row's same-instant chain keys.
    // Testnet arms per chain at the indexer row values; bare testnet stays unarmed.
    registry.addGate('bridge_revive_admission.BRIDGE_REVIVE_ADMISSION_ACTIVATION', 'height', {
        mainnet: 981500,
        'BTC:mainnet': 981500,
        'LTC:mainnet': 3235500,
        'DOGE:mainnet': 6512500,
        'BTC:testnet': 166300,
        'LTC:testnet': 5162100,
        'DOGE:testnet': 68166900,
        testnet: UNARMED,
        regtest: 0,
    });
}

module.exports = { registerLocalRows };
