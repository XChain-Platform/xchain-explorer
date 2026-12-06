// Copyright © 2025-2026 Dankest, LLC
// SPDX-License-Identifier: AGPL-3.0-or-later

import {
    Code2,
    FileX2,
    Gift,
    LockKeyhole,
    Undo2,
    Users,
} from 'lucide-react';

import {
    addressCell,
    amountCell,
    blockCell,
    numberCell,
    textCell,
    timeCell,
    tokenCell,
} from '../../lists/cells.jsx';
import { stakesLanding } from '../../pages/stakes/stakesLanding.jsx';

const columns = (...definitions) => Object.freeze(definitions.map(Object.freeze));

const BLOCK = () => blockCell('Block');
const TIME = () => timeCell('Time');
const SOURCE = () => addressCell('Source', 'source');
const PUBKEY = (label = 'Signing Pubkey') => textCell(label, 'signing_pubkey');
const AMOUNT = () => amountCell('Amount', 'amount');
const CONTRACT = () => Object.freeze({
    label: 'Contract',
    field: 'target_contract_index',
    format: 'int',
    link: 'contract',
    numeric: true,
});

export const configs = Object.freeze([
    Object.freeze({
        path: 'stakes',
        endpoint: 'stakes',
        icon: LockKeyhole,
        title: 'Stakes',
        multiChain: true,
        landing: stakesLanding,
        columns: columns(
            BLOCK(),
            TIME(),
            SOURCE(),
            PUBKEY(),
            numberCell('Version', 'version'),
            AMOUNT(),
        ),
    }),
    Object.freeze({
        path: 'unstakes',
        endpoint: 'unstakes',
        icon: Undo2,
        title: 'Unstakes',
        multiChain: true,
        columns: columns(
            BLOCK(),
            TIME(),
            SOURCE(),
            PUBKEY(),
            AMOUNT(),
            blockCell('Cooldown End', 'cooldown_end_block'),
        ),
    }),
    Object.freeze({
        path: 'delegations',
        endpoint: 'delegations',
        icon: Users,
        title: 'Delegations',
        multiChain: true,
        columns: columns(BLOCK(), TIME(), SOURCE(), PUBKEY()),
    }),
    Object.freeze({
        path: 'contract_delegations',
        endpoint: 'contractDelegations',
        icon: Code2,
        title: 'Contract Delegations',
        multiChain: true,
        columns: columns(
            BLOCK(),
            TIME(),
            SOURCE(),
            PUBKEY(),
            CONTRACT(),
            tokenCell('Tick', 'tick'),
            blockCell('Activation', 'activation_block'),
            blockCell('Deactivation', 'deactivation_block'),
        ),
    }),
    Object.freeze({
        path: 'delegation_revocations',
        endpoint: 'delegationRevocations',
        icon: FileX2,
        title: 'Delegation Revocations',
        multiChain: true,
        columns: columns(
            BLOCK(),
            TIME(),
            SOURCE(),
            PUBKEY('Revoked Pubkey'),
            blockCell('Deactivation Block', 'deactivation_block'),
        ),
    }),
    Object.freeze({
        path: 'collects',
        endpoint: 'collects',
        icon: Gift,
        title: 'Reward Claims',
        multiChain: true,
        columns: columns(BLOCK(), TIME(), SOURCE(), AMOUNT()),
    }),
    Object.freeze({
        path: 'contract_stakes',
        endpoint: 'contractStakes',
        icon: LockKeyhole,
        title: 'Contract Stakes',
        multiChain: true,
        columns: columns(
            BLOCK(),
            TIME(),
            SOURCE(),
            PUBKEY(),
            CONTRACT(),
            tokenCell('Token', 'tick'),
            AMOUNT(),
        ),
    }),
    Object.freeze({
        path: 'contract_unstakes',
        endpoint: 'contractUnstakes',
        icon: Undo2,
        title: 'Contract Unstakes',
        multiChain: true,
        columns: columns(
            BLOCK(),
            TIME(),
            SOURCE(),
            PUBKEY(),
            CONTRACT(),
            tokenCell('Token', 'tick'),
            AMOUNT(),
            blockCell('Cooldown End', 'cooldown_end_block'),
        ),
    }),
]);
