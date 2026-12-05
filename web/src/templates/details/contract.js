// Copyright © 2025-2026 Dankest, LLC
// SPDX-License-Identifier: AGPL-3.0-or-later

import { createElement, useState } from 'react';
import { FileCode, LockKeyhole, Play, Radio } from 'lucide-react';
import { AddressText } from '@xchain-wallet/core/ui/AddressText.jsx';

import { apiClient } from '../../api/client.js';
import { addressHref } from '../../lists/addressHref.js';
import {
    actionCell,
    addressCell,
    amountCell,
    blockCell,
    contractCell,
    numberCell,
    textCell,
    timeCell,
    tokenCell,
} from '../../lists/cells.jsx';
import cellStyles from '../../lists/cells.module.css';
import { Tag } from '../../parts/Tag.jsx';
import { int } from '../../parts/format.js';

const DASH = '–';

function present(value) {
    return value !== null && value !== undefined && value !== '';
}

function contractStatusValue(status) {
    if (!present(status)) return DASH;
    const value = String(status);
    return createElement(
        Tag,
        { ok: status === 'valid' },
        value.charAt(0).toUpperCase() + value.slice(1),
    );
}

function contractDeployerValue(source, coin) {
    if (!present(source)) return DASH;
    const address = String(source);
    return createElement(
        'a',
        {
            href: addressHref(address, coin),
            title: address,
            style: { display: 'block', minWidth: 0, whiteSpace: 'nowrap' },
        },
        createElement(AddressText, { address, className: cellStyles.linkedAddress }),
    );
}

function contractCodeHashValue(hash) {
    if (!present(hash)) return DASH;
    const value = String(hash);
    const text = value.length <= 24 ? value : `${value.slice(0, 12)}…${value.slice(-8)}`;
    return createElement(
        'span',
        {
            title: value,
            style: { fontFamily: 'var(--xc-font-mono)', whiteSpace: 'nowrap' },
        },
        text,
    );
}

function contractName(contract) {
    const name = String(contract.meta_name ?? '').trim();
    const version = String(contract.meta_version ?? '').trim().replace(/^[vV](?=\d)/, '');
    if (!name) return 'Unnamed contract';
    return version ? `${name} v${version}` : name;
}

function methods(contract) {
    if (!Array.isArray(contract.methods)) return 'Could not determine methods';
    return contract.methods.length ? contract.methods.join(', ') : 'None';
}

function constructorParams(value) {
    if (value === null || value === undefined || value === '') return DASH;
    return String(value).split('|').map((part, index) => `param ${index + 1}: ${part}`).join('; ');
}

function permissions(contract) {
    if (contract.permissions_error) return 'Could not determine permissions';
    if (contract.permissions === null || contract.permissions === undefined) return 'Unrestricted';
    return contract.permissions.length ? contract.permissions.join(', ') : 'Nothing';
}

function maxTake(value) {
    return value === null || value === undefined ? 'Global cap' : `${Number(value) / 100}%`;
}

function coinFromLocation() {
    const parts = globalThis.location?.pathname?.split('/').filter(Boolean) ?? [];
    const contractIndex = parts.indexOf('contract');
    return contractIndex > 0 ? decodeURIComponent(parts[contractIndex - 1]) : null;
}

function resultNode(result) {
    if (result === null) return null;
    return createElement('pre', { role: 'status' }, JSON.stringify(result, null, 2));
}

function ContractReadSimulator({ contract }) {
    const availableMethods = Array.isArray(contract.methods) ? contract.methods : [];
    const [method, setMethod] = useState(availableMethods[0] ?? '');
    const [params, setParams] = useState('');
    const [caller, setCaller] = useState('');
    const [result, setResult] = useState(null);
    const [pending, setPending] = useState(false);

    const submit = async (event) => {
        event.preventDefault();
        const coin = coinFromLocation();
        if (!coin || !method) {
            setResult({ error: !coin ? 'Contract route is unavailable.' : 'Enter a method.' });
            return;
        }
        setPending(true);
        try {
            const response = await apiClient.read(
                'contractCall',
                { COIN: coin, CONTRACT_INDEX: contract.action_index },
                {
                    method: 'POST',
                    body: {
                        method,
                        params: params === '' ? [] : params.split('|'),
                        caller: caller || null,
                    },
                },
            );
            setResult(response);
        } catch (error) {
            setResult({ error: error.message });
        } finally {
            setPending(false);
        }
    };

    return createElement(
        'details',
        null,
        createElement('summary', null, 'Read Contract'),
        createElement(
            'form',
            { onSubmit: submit },
            createElement('label', null, 'Method', createElement('input', {
                'aria-label': 'Method',
                list: 'contract-methods',
                value: method,
                onChange: (event) => setMethod(event.target.value),
            })),
            createElement(
                'datalist',
                { id: 'contract-methods' },
                ...availableMethods.map((name) => createElement('option', { key: name, value: name })),
            ),
            createElement('label', null, 'Parameters', createElement('input', {
                'aria-label': 'Parameters',
                placeholder: 'pipe-separated positional values',
                value: params,
                onChange: (event) => setParams(event.target.value),
            })),
            createElement('label', null, 'Caller', createElement('input', {
                'aria-label': 'Caller',
                value: caller,
                onChange: (event) => setCaller(event.target.value),
            })),
            createElement('button', { type: 'submit', disabled: pending }, pending ? 'Running…' : 'Run simulation'),
            resultNode(result),
        ),
    );
}

function ContractProofRequest({ contractIndex }) {
    const [key, setKey] = useState('');
    const [result, setResult] = useState(null);
    const [pending, setPending] = useState(false);

    const submit = async (event) => {
        event.preventDefault();
        const coin = coinFromLocation();
        if (!coin || !key) {
            setResult({ error: !coin ? 'Contract route is unavailable.' : 'Enter a state key.' });
            return;
        }
        setPending(true);
        try {
            const response = await apiClient.read('contractStateProof', {
                COIN: coin,
                CONTRACT_INDEX: contractIndex,
                KEY: key,
            });
            setResult(response);
        } catch (error) {
            setResult({ error: error.message });
        } finally {
            setPending(false);
        }
    };

    return createElement(
        'details',
        null,
        createElement('summary', null, 'Contract State Proof'),
        createElement(
            'form',
            { onSubmit: submit },
            createElement('label', null, 'State key', createElement('input', {
                'aria-label': 'State key',
                value: key,
                onChange: (event) => setKey(event.target.value),
            })),
            createElement('button', { type: 'submit', disabled: pending }, pending ? 'Requesting…' : 'Request Proof'),
            resultNode(result),
        ),
    );
}

function contractHeader(contract, coin) {
    const stakeable = contract.cooldown_blocks !== null && contract.cooldown_blocks !== undefined;
    const actions = [
        contract.vm_query_enabled
            ? createElement(ContractReadSimulator, { contract, key: 'read' })
            : null,
        createElement(ContractProofRequest, {
            contractIndex: contract.action_index,
            key: 'proof',
        }),
    ].filter(Boolean);

    return {
        icon: FileCode,
        title: contractName(contract),
        sub: `Contract ${int(contract.action_index)}`,
        actions,
        left: [
            { label: 'Contract', value: int(contract.action_index) },
            { label: 'Deployer', value: contractDeployerValue(contract.source, coin) },
            { label: 'Code Hash', value: contractCodeHashValue(contract.code_hash) },
            { label: 'Methods', value: methods(contract) },
            { label: 'Constructor Params', value: constructorParams(contract.constructor_params) },
            { label: 'API Version', value: contract.api_version ?? DASH },
            { label: 'Status', value: contractStatusValue(contract.status) },
        ],
        right: [
            { label: 'Description', value: contract.meta_description ?? DASH },
            {
                label: 'Owner Withdraw',
                value: contract.owner_withdraw === null || contract.owner_withdraw === undefined
                    ? 'Not declared'
                    : contract.owner_withdraw ? 'Allowed' : 'Disabled',
            },
            { label: 'Staking', value: stakeable ? 'Stakeable' : 'No' },
            { label: 'Cooldown', value: stakeable ? `${int(contract.cooldown_blocks)} blocks` : DASH },
            { label: 'Slash Destination', value: stakeable ? contract.slash_destination ?? 'BURN' : DASH },
            { label: 'Can Emit', value: permissions(contract) },
            { label: 'Max Fee Take', value: maxTake(contract.max_take_bps) },
        ],
    };
}

const columns = (...definitions) => Object.freeze(definitions.map(Object.freeze));

const contractParams = ({ COIN, QUERY }) => ({ COIN, QUERY, TYPE: 'contract' });

export const configs = Object.freeze([
    Object.freeze({
        type: 'contract',
        endpoint: 'contract',
        params: (query) => ({ QUERY: query }),
        header: contractHeader,
        tabs: Object.freeze([
            Object.freeze({
                key: 'executions',
                label: 'Executions',
                icon: Play,
                endpoint: 'contractExecutions',
                params: contractParams,
                columns: columns(
                    numberCell('#', 'action_index'),
                    blockCell('Block'),
                    timeCell('Time'),
                    contractCell('Contract', 'contract_index'),
                    addressCell('Caller', 'caller'),
                    textCell('Method', 'method_name'),
                    numberCell('Gas Used', 'gas_used'),
                ),
            }),
            Object.freeze({
                key: 'stakes',
                label: 'Stakes',
                icon: LockKeyhole,
                endpoint: 'contractStakesOf',
                params: contractParams,
                columns: columns(
                    numberCell('#', 'action_index'),
                    blockCell('Block'),
                    timeCell('Time'),
                    addressCell('Source', 'source'),
                    textCell('Signing Pubkey', 'signing_pubkey'),
                    contractCell('Contract', 'target_contract_index'),
                    tokenCell('Token', 'tick'),
                    amountCell('Amount', 'amount'),
                ),
            }),
            Object.freeze({
                key: 'emissions',
                label: 'Emissions',
                icon: Radio,
                endpoint: 'contractEmissions',
                params: contractParams,
                columns: columns(
                    numberCell('#', 'id'),
                    blockCell('Block'),
                    timeCell('Time'),
                    numberCell('Execution', 'execution_index'),
                    contractCell('Contract', 'contract_index'),
                    numberCell('Position', 'position'),
                    actionCell('Emitted Action', 'emitted_action'),
                    numberCell('Child Action', 'action_index'),
                    textCell('Status', 'status'),
                ),
            }),
        ]),
    }),
]);
