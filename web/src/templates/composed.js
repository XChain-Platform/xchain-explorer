// Copyright © 2025-2026 Dankest, LLC
// SPDX-License-Identifier: AGPL-3.0-or-later

import { createElement, useEffect, useState } from 'react';

import { apiClient, createClient } from '../api/client.js';
import endpoints from '../api/endpoints.json';
import { baseOf, CHAIN_LABELS, isCoin, NETWORK_LABELS } from '../api/networks.js';
import {
    actionCell,
    addressCell,
    textCell,
    timeCell,
} from '../lists/cells.jsx';
import { countFromResponse, rowsFromResponse } from '../lists/useTabCounts.js';
import { Card } from '../parts/Card.jsx';
import { DataTable } from '../parts/DataTable.jsx';
import { HeaderLine } from '../parts/HeaderLine.jsx';
import { StatCard } from '../parts/StatCard.jsx';
import { int } from '../parts/format.js';
import homeStyles from '../pages/home/home.module.css';
import { tableColumns } from './ListPage.jsx';
import { configs as governanceLists } from './lists/governance.js';

const PAGE_SIZE = 25;
const EMPTY_CONFIG = Object.freeze({ sources: Object.freeze([]) });
const GOVERNANCE_PATHS = new Set(['polls', 'governance_proposals']);
const GOVERNANCE_LISTS = governanceLists.filter(({ path }) => GOVERNANCE_PATHS.has(path));

const governanceSources = GOVERNANCE_LISTS.map((config) => Object.freeze({
    key: config.path,
    endpoint: config.endpoint,
    title: config.path === 'polls' ? 'Token Polls' : 'Network Parameter Proposals',
    columns: Object.freeze(tableColumns(config.columns)),
}));

const mempoolSources = [Object.freeze({
    key: 'mempool',
    endpoint: 'mempool',
    title: 'Unconfirmed Actions',
    columns: Object.freeze([
        textCell('Status', 'status'),
        timeCell('Time', 'first_seen'),
        actionCell('Action'),
        addressCell('Source', 'source'),
        textCell('Payload', 'data'),
        textCell('Transaction', 'tx_hash'),
    ]),
    mapRows: (rows) => rows.map((row) => ({ ...row, status: 'Pending' })),
})];

export const configs = Object.freeze([
    Object.freeze({
        path: 'governance',
        title: 'Governance',
        description: 'Token polls and network parameter proposals are separate governance systems.',
        sources: Object.freeze(governanceSources),
    }),
    Object.freeze({
        path: 'mempool',
        title: 'Mempool',
        description: 'Unconfirmed actions read from this coin\'s mempool before indexer validation.',
        sources: Object.freeze(mempoolSources),
    }),
]);

export function composedConfig(path, pageConfigs = configs) {
    return pageConfigs.find((config) => config.path === path) ?? null;
}

const mempoolClient = createClient({
    templates: { mempool: endpoints.mempool },
    isCoin,
    fetch: (...args) => globalThis.fetch(...args),
    sleep: (milliseconds) => new Promise((resolve) => setTimeout(resolve, milliseconds)),
    now: () => Date.now(),
    timeoutMs: 10000,
});

const defaultClient = Object.freeze({
    read(endpoint, params, options) {
        return (endpoint === 'mempool' ? mempoolClient : apiClient).read(
            endpoint,
            params,
            options,
        );
    },
});

function initialSources(pageConfig) {
    return Object.fromEntries(pageConfig.sources.map(({ key }) => [key, {
        response: null,
        error: null,
        loading: true,
    }]));
}

function useSourceResponses(pageConfig, client, coin) {
    const [state, setState] = useState(() => initialSources(pageConfig));

    useEffect(() => {
        let active = true;
        setState(initialSources(pageConfig));

        pageConfig.sources.forEach((source) => {
            client.read(
                source.endpoint,
                { COIN: coin },
                { query: { limit: PAGE_SIZE } },
            ).then(
                (response) => {
                    if (!active) return;
                    setState((current) => ({
                        ...current,
                        [source.key]: { response, error: null, loading: false },
                    }));
                },
                (error) => {
                    if (!active) return;
                    setState((current) => ({
                        ...current,
                        [source.key]: { response: null, error, loading: false },
                    }));
                },
            );
        });

        return () => { active = false; };
    }, [client, coin, pageConfig]);

    return state;
}

function chainLine(coin, network) {
    const chain = CHAIN_LABELS[baseOf(coin)] ?? coin;
    const networkName = NETWORK_LABELS[network] ?? network;
    return `${chain} (${coin}) · ${networkName}`;
}

function SourceStat({ source, result }) {
    let value = 'Loading';
    if (result.error) value = 'Unavailable';
    if (result.response) value = int(countFromResponse(result.response));

    return createElement(StatCard, {
        className: homeStyles.stat,
        label: source.title,
        value,
    });
}

function SourceTable({ coin, source, result }) {
    const rows = source.mapRows
        ? source.mapRows(rowsFromResponse(result.response))
        : rowsFromResponse(result.response);

    return createElement(
        Card,
        { title: source.title, className: homeStyles.listCard },
        result.error
            ? createElement('p', { role: 'alert' }, 'This data could not be loaded.')
            : null,
        result.loading
            ? createElement('p', { role: 'status' }, `Loading ${source.title.toLowerCase()}...`)
            : null,
        result.response
            ? createElement(DataTable, {
                columns: source.columns,
                rows,
                context: { coin, list: source.key },
            })
            : null,
    );
}

export function ComposedPage({
    client = defaultClient,
    coin,
    network,
    path,
    config,
    pageConfig = config?.path ? config : composedConfig(path),
}) {
    const results = useSourceResponses(pageConfig ?? EMPTY_CONFIG, client, coin);
    if (!pageConfig) return null;
    const tableClassName = pageConfig.sources.length > 1 ? homeStyles.lists : '';

    return createElement(
        'main',
        { className: homeStyles.main },
        createElement(HeaderLine, {
            title: pageConfig.title,
            sub: `${chainLine(coin, network)} · ${pageConfig.description}`,
        }),
        createElement(
            'section',
            {
                className: homeStyles.stats,
                style: {
                    gridTemplateColumns: `repeat(${pageConfig.sources.length}, minmax(0, 1fr))`,
                },
                'aria-label': `${pageConfig.title} statistics`,
            },
            pageConfig.sources.map((source) => createElement(SourceStat, {
                key: source.key,
                source,
                result: results[source.key],
            })),
        ),
        createElement(
            'div',
            { className: tableClassName },
            pageConfig.sources.map((source) => createElement(SourceTable, {
                key: source.key,
                coin,
                source,
                result: results[source.key],
            })),
        ),
    );
}
