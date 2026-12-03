// Copyright © 2025-2026 Dankest, LLC
// SPDX-License-Identifier: AGPL-3.0-or-later

import {
    ArrowDownToLine,
    ArrowUpFromLine,
    Code2,
    PackageOpen,
    Play,
} from 'lucide-react';

const block = Object.freeze({
    label: 'Block',
    field: 'block_index',
    format: 'int',
    link: 'block',
    numeric: true,
});
const time = Object.freeze({ label: 'Time', field: 'timestamp', format: 'ago' });
const source = Object.freeze({ label: 'Source', field: 'source', link: 'address' });
const contract = Object.freeze({
    label: 'Contract',
    field: 'contract_index',
    format: 'int',
    link: 'contract',
    numeric: true,
});

export const configs = Object.freeze([
    Object.freeze({
        path: 'contracts',
        endpoint: 'contracts',
        icon: Code2,
        title: 'Contracts',
        columns: Object.freeze([
            block,
            time,
            source,
            Object.freeze({ label: 'Name', field: 'meta_name' }),
            Object.freeze({ label: 'Code Hash', field: 'code_hash', format: 'short' }),
            Object.freeze({ label: 'API', field: 'api_version' }),
            Object.freeze({
                label: 'Staking',
                field: 'cooldown_blocks',
                format: 'int',
                numeric: true,
            }),
        ]),
    }),
    Object.freeze({
        path: 'deploy_chunks',
        endpoint: 'deployChunks',
        icon: PackageOpen,
        title: 'Deploy Chunks',
        columns: Object.freeze([
            block,
            time,
            Object.freeze({ label: 'Deployer', field: 'source', link: 'address' }),
            Object.freeze({ label: 'Code Hash', field: 'code_hash', format: 'short' }),
            Object.freeze({
                label: 'Chunk #',
                field: 'chunk_index',
                format: 'int',
                numeric: true,
            }),
            Object.freeze({
                label: 'Total',
                field: 'total_chunks',
                format: 'int',
                numeric: true,
            }),
        ]),
    }),
    Object.freeze({
        path: 'executions',
        endpoint: 'executions',
        icon: Play,
        title: 'Contract Executions',
        columns: Object.freeze([
            block,
            time,
            contract,
            Object.freeze({ label: 'Caller', field: 'caller', link: 'address' }),
            Object.freeze({ label: 'Method', field: 'method_name' }),
            Object.freeze({
                label: 'Gas Used',
                field: 'gas_used',
                format: 'int',
                numeric: true,
            }),
        ]),
    }),
    Object.freeze({
        path: 'deposits',
        endpoint: 'deposits',
        icon: ArrowDownToLine,
        title: 'Contract Deposits',
        columns: Object.freeze([
            block,
            time,
            source,
            contract,
            Object.freeze({ label: 'Token', field: 'tick', link: 'token' }),
            Object.freeze({ label: 'Amount', field: 'amount', format: 'amount', numeric: true }),
        ]),
    }),
    Object.freeze({
        path: 'withdrawals',
        endpoint: 'withdrawals',
        icon: ArrowUpFromLine,
        title: 'Contract Withdrawals',
        columns: Object.freeze([
            block,
            time,
            source,
            contract,
            Object.freeze({ label: 'Token', field: 'tick', link: 'token' }),
            Object.freeze({ label: 'Amount', field: 'amount', format: 'amount', numeric: true }),
        ]),
    }),
]);
