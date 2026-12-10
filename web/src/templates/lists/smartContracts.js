// Copyright © 2025-2026 Dankest, LLC
// SPDX-License-Identifier: AGPL-3.0-or-later

import {
    ArrowDownToLine,
    ArrowUpFromLine,
    Code2,
    PackageOpen,
    Play,
} from 'lucide-react';

import {
    addressCell,
    blockCell,
    contractCell,
    numberCell,
    textCell,
    timeCell,
} from '../../lists/cells.jsx';
import { contractsLanding } from '../../pages/contracts/contractsLanding.jsx';
import { executionsLanding } from '../../pages/executions/ExecutionsLanding.jsx';

const columns = (...definitions) => Object.freeze(definitions.map(Object.freeze));

const block = Object.freeze(blockCell('Block'));
const time = Object.freeze(timeCell('Time'));
const source = Object.freeze(addressCell('Source', 'source'));
const contract = Object.freeze(contractCell('Contract', 'contract_index'));

export const configs = Object.freeze([
    Object.freeze({
        path: 'contracts',
        endpoint: 'contracts',
        multiChain: true,
        landing: contractsLanding,
        icon: Code2,
        title: 'Contracts',
        columns: columns(
            block,
            time,
            source,
            textCell('Name', 'meta_name'),
            textCell('Code Hash', 'code_hash'),
            textCell('API', 'api_version'),
            numberCell('Staking', 'cooldown_blocks'),
        ),
    }),
    Object.freeze({
        path: 'deploy_chunks',
        endpoint: 'deployChunks',
        multiChain: true,
        icon: PackageOpen,
        title: 'Deploy Chunks',
        columns: columns(
            block,
            time,
            addressCell('Deployer', 'source'),
            textCell('Code Hash', 'code_hash'),
            numberCell('Chunk #', 'chunk_index'),
            numberCell('Total', 'total_chunks'),
        ),
    }),
    Object.freeze({
        path: 'executions',
        endpoint: 'executions',
        multiChain: true,
        landing: executionsLanding,
        icon: Play,
        title: 'Contract Executions',
        columns: columns(
            block,
            time,
            contract,
            addressCell('Caller', 'caller'),
            textCell('Method', 'method_name'),
            numberCell('Gas Used', 'gas_used'),
        ),
    }),
    Object.freeze({
        path: 'deposits',
        endpoint: 'deposits',
        multiChain: true,
        icon: ArrowDownToLine,
        title: 'Contract Deposits',
        columns: columns(
            block,
            time,
            source,
            contract,
            textCell('Token', 'tick'),
            numberCell('Amount', 'amount'),
        ),
    }),
    Object.freeze({
        path: 'withdrawals',
        endpoint: 'withdrawals',
        multiChain: true,
        icon: ArrowUpFromLine,
        title: 'Contract Withdrawals',
        columns: columns(
            block,
            time,
            source,
            contract,
            textCell('Token', 'tick'),
            numberCell('Amount', 'amount'),
        ),
    }),
]);
