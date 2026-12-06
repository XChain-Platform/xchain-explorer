// Copyright © 2025-2026 Dankest, LLC
// SPDX-License-Identifier: AGPL-3.0-or-later

import { createElement, useState } from 'react';
import {
    Activity,
    Banknote,
    Blocks,
    ChartCandlestick,
    CircleDollarSign,
    Combine,
    History,
    Link,
    List,
    MapPin,
    Moon,
    Settings2,
} from 'lucide-react';

import { apiClient } from '../../api/client.js';
import {
    actionCell,
    addressCell,
    amountCell,
    blockCell,
    detailsCell,
    numberCell,
    textCell,
    timeCell,
    tokenCell,
} from '../../lists/cells.jsx';
import { actionsLanding } from '../../pages/actions/ActionsLanding.jsx';
import { addressesLanding } from '../../pages/addresses/addressesLanding.jsx';
import { blocksLanding } from '../../pages/blocks/blocksLanding.jsx';
import { Card } from '../../parts/Card.jsx';

export const FEE_QUOTE_ENDPOINT = 'feequote';

function titleCase(value) {
    const text = String(value ?? '');
    return text ? `${text.charAt(0).toUpperCase()}${text.slice(1)}` : '–';
}

function feePreference(value) {
    if (value === null || value === undefined || value === '') return '–';
    return Number(value) === 1 ? 'Destroy' : 'Donate';
}

function booleanLabel(value) {
    if (value === null || value === undefined || value === '') return '–';
    return value === true || Number(value) === 1 ? 'True' : 'False';
}

function listType(value) {
    if (Number(value) === 1) return 'Token';
    if (Number(value) === 2) return 'Address';
    return titleCase(value);
}

function editType(value) {
    if (Number(value) === 1) return 'Add';
    if (Number(value) === 2) return 'Remove';
    if (Number(value) === 0) return 'Create';
    return titleCase(value);
}

function controllerEvent(value) {
    return value === true || Number(value) === 1 ? 'Unbind' : 'Bind';
}

function feeMethod(value) {
    if (Number(value) === 1) return 'Destroy';
    if (Number(value) === 0) return 'Donate';
    return titleCase(value);
}

function indexedLabel(value, row) {
    let labels = row?.outcomes;
    if (typeof labels === 'string') {
        try {
            labels = JSON.parse(labels);
        } catch {
            labels = labels.split(',').map((label) => label.trim());
        }
    }
    const label = Array.isArray(labels) ? labels[Number(value)] : null;
    return label === null || label === undefined || label === ''
        ? value ?? '–'
        : `${value}: ${label}`;
}

function actionSummary(value) {
    if (!value || typeof value !== 'object') return value ?? 'No XChain actions';
    const entries = Object.entries(value)
        .filter(([, count]) => Number(count) > 0)
        .map(([name, count]) => `${count} ${name.replaceAll('_', ' ')}`);
    return entries.length > 0 ? entries.join(', ') : 'No XChain actions';
}

function linkedAction(coinField, indexField) {
    return {
        label: coinField === 'coin1' ? 'Action 1' : 'Action 2',
        field: (row) => {
            const coin = row?.[coinField];
            const index = row?.[indexField];
            return coin && index !== null && index !== undefined ? `${coin}-${index}` : null;
        },
        link: (_value, row) => {
            const coin = row?.[coinField];
            const index = row?.[indexField];
            return coin && index !== null && index !== undefined
                ? `/${encodeURIComponent(coin)}/action/${encodeURIComponent(index)}`
                : null;
        },
    };
}

function quoteInput(label, name, placeholder, required = false) {
    return createElement(
        'label',
        null,
        createElement('span', null, label),
        createElement('input', { name, placeholder, required }),
    );
}

export function FeeQuoteCard({ coin, client = apiClient, endpoint = FEE_QUOTE_ENDPOINT }) {
    const [pending, setPending] = useState(false);
    const [result, setResult] = useState(null);
    const [error, setError] = useState(null);

    async function submit(event) {
        event.preventDefault();
        const values = new FormData(event.currentTarget);
        const action = String(values.get('action') ?? '').trim();
        if (!action) {
            setError('Action is required.');
            return;
        }
        const query = { action };
        for (const name of ['params', 'source', 'feeOutputSats']) {
            const value = String(values.get(name) ?? '').trim();
            if (value) query[name] = value;
        }
        setPending(true);
        setError(null);
        setResult(null);
        try {
            setResult(await client.read(endpoint, { COIN: coin }, { query }));
        } catch (reason) {
            setError(reason?.body?.error ?? reason?.message ?? 'Fee quote failed.');
        } finally {
            setPending(false);
        }
    }

    return createElement(
        Card,
        { title: 'Fee Quote Sandbox' },
        createElement(
            'p',
            null,
            'Estimate the native-coin fee for an action. This read-only request broadcasts nothing.',
        ),
        createElement(
            'form',
            { 'aria-label': 'Fee quote', onSubmit: submit },
            quoteInput('Action', 'action', 'ISSUE', true),
            quoteInput('Params (pipe-delimited, optional)', 'params', '0|NEWTICK'),
            quoteInput('Source address (optional)', 'source', 'source address'),
            quoteInput('Fee output (sats, optional)', 'feeOutputSats', '2000'),
            createElement(
                'button',
                { type: 'submit', disabled: pending },
                pending ? 'Getting quote...' : 'Get Fee Quote',
            ),
        ),
        error ? createElement('p', { role: 'alert' }, error) : null,
        result ? createElement('pre', { 'aria-live': 'polite' }, JSON.stringify(result, null, 2)) : null,
    );
}

export const configs = [
    {
        path: 'blocks',
        endpoint: 'blocks',
        icon: Blocks,
        title: 'Blocks',
        multiChain: true,
        landing: blocksLanding,
        columns: [
            blockCell('Block'),
            timeCell('Time'),
            { label: 'Actions', field: 'actions', format: actionSummary },
        ],
    },
    {
        path: 'actions',
        endpoint: 'history',
        icon: Activity,
        title: 'All Actions',
        multiChain: true,
        landing: actionsLanding,
        columns: [
            blockCell('Block'),
            timeCell('Time'),
            actionCell('Action'),
            detailsCell('Details'),
        ],
    },
    {
        path: 'addresses',
        endpoint: 'addresses',
        icon: MapPin,
        title: 'Addresses',
        multiChain: true,
        landing: addressesLanding,
        columns: [
            blockCell('Block'),
            timeCell('Time'),
            addressCell('Source', 'source'),
            { label: 'Fee Preference', field: 'fee_preference', format: feePreference },
            { label: 'Require Memo', field: 'require_memo', format: booleanLabel },
        ],
    },
    {
        path: 'lists',
        endpoint: 'lists',
        icon: List,
        title: 'Lists',
        multiChain: true,
        columns: [
            blockCell('Block'),
            timeCell('Time'),
            addressCell('Source', 'source'),
            { label: 'List Type', field: 'type', format: listType },
            { label: 'Edit Type', field: 'edit', format: editType },
        ],
    },
    {
        path: 'links',
        endpoint: 'links',
        icon: Link,
        title: 'Links',
        multiChain: true,
        columns: [
            blockCell('Block'),
            timeCell('Time'),
            addressCell('Source', 'source'),
            linkedAction('coin1', 'coin1_action_index'),
            linkedAction('coin2', 'coin2_action_index'),
            textCell('Memo', 'memo'),
        ],
    },
    {
        path: 'batches',
        endpoint: 'batches',
        icon: Combine,
        title: 'Batches',
        multiChain: true,
        columns: [
            blockCell('Block'),
            timeCell('Time'),
            addressCell('Source', 'source'),
        ],
    },
    {
        path: 'sleeps',
        endpoint: 'sleeps',
        icon: Moon,
        title: 'Sleeps',
        multiChain: true,
        columns: [
            blockCell('Block'),
            timeCell('Time'),
            addressCell('Source', 'source'),
            textCell('Type', 'type'),
            tokenCell('Token', 'tick'),
            blockCell('Resume Block', 'resume_block'),
        ],
    },
    {
        path: 'fees',
        endpoint: 'fees',
        icon: Banknote,
        title: 'Fees',
        multiChain: true,
        aboveTable: FeeQuoteCard,
        feeQuoteEndpoint: FEE_QUOTE_ENDPOINT,
        columns: [
            blockCell('Block'),
            timeCell('Time'),
            addressCell('Source', 'source'),
            tokenCell('Token', 'tick'),
            amountCell('Amount', 'amount'),
            { label: 'Method', field: 'method', format: feeMethod },
            actionCell('Action'),
        ],
    },
    {
        path: 'controllers',
        endpoint: 'controllers',
        icon: Settings2,
        title: 'Controller Bindings',
        multiChain: true,
        columns: [
            blockCell('Block'),
            timeCell('Time'),
            textCell('Scope', 'scope'),
            {
                label: 'Subject',
                field: 'subject',
                link: (value, row, context) => (
                    `/${encodeURIComponent(context.coin)}/${row.scope === 'address' ? 'address' : 'token'}/${encodeURIComponent(value)}`
                ),
            },
            textCell('Class', 'action_class'),
            {
                label: 'Guard',
                field: 'contract_index',
                format: 'int',
                link: 'contract',
                numeric: true,
            },
            { label: 'Event', field: 'is_unbind', format: controllerEvent },
            numberCell('Cooldown', 'cooldown_blocks'),
            numberCell('Drop Block', 'cooldown_end_block'),
        ],
    },
    {
        path: 'bet_feeds',
        endpoint: 'betFeeds',
        icon: ChartCandlestick,
        title: 'Betting Markets',
        multiChain: true,
        columns: [
            blockCell('Block'),
            timeCell('Time'),
            addressCell('Oracle', 'source'),
            tokenCell('Token', 'tick'),
            textCell('Market', 'label'),
            textCell('Status', 'feed_status'),
            timeCell('Closes', 'deadline'),
        ],
    },
    {
        path: 'bets',
        endpoint: 'bets',
        icon: CircleDollarSign,
        title: 'Bets',
        multiChain: true,
        columns: [
            blockCell('Block'),
            timeCell('Time'),
            addressCell('Bettor', 'source'),
            {
                label: 'Market',
                field: 'feed_action_index',
                format: 'int',
                link: 'bet_feed',
                numeric: true,
            },
            { label: 'Outcome', field: 'outcome', format: indexedLabel },
            tokenCell('Token', 'tick'),
            amountCell('Stake', 'amount'),
            textCell('Status', 'bet_status'),
        ],
    },
    {
        path: 'history',
        endpoint: 'history',
        icon: History,
        title: 'History',
        multiChain: true,
        columns: [
            blockCell('Block'),
            timeCell('Time'),
            actionCell('Action'),
            detailsCell('Details'),
        ],
    },
];
