// Copyright © 2025-2026 Dankest, LLC
// SPDX-License-Identifier: AGPL-3.0-or-later

import { createElement, useCallback, useEffect, useRef, useState } from 'react';

import { apiClient, createClient } from '../api/client.js';
import endpoints from '../api/endpoints.json';
import { baseOf, CHAIN_LABELS, isCoin, NETWORK_LABELS } from '../api/networks.js';
import {
    actionCell,
    addressCell,
    textCell,
    timeCell,
    viewCell,
} from '../lists/cells.jsx';
import { listPageSize, pagerState } from '../lists/listPaging.js';
import listStyles from '../lists/listTab.module.css';
import { PagingBar } from '../lists/PagingBar.jsx';
import { usePreference } from '../shell/preferences.js';
import { useUrlPage } from '../shell/urlState.js';
import { countFromResponse, rowsFromResponse } from '../lists/useTabCounts.js';
import { Card } from '../parts/Card.jsx';
import { DataTable } from '../parts/DataTable.jsx';
import { HeaderLine } from '../parts/HeaderLine.jsx';
import { StatCard } from '../parts/StatCard.jsx';
import { int } from '../parts/format.js';
import { useCoalescedRefresh } from '../live/useCoalescedRefresh.js';
import { useLiveChannel } from '../live/useLiveChannel.js';
import { useLiveRefreshPolling } from '../live/useLiveRefreshPolling.js';
import homeStyles from '../pages/home/home.module.css';
import { loadPending } from '../pages/mempool/loadPending.js';
import { pendingDetailsCell } from '../pages/mempool/pendingDetails.jsx';
import { GovernanceLanding } from '../pages/governance/GovernanceLanding.jsx';
import { chainName } from '../pages/governance/governanceStats.js';
import { loadGovernanceStats } from '../pages/governance/loadGovernanceStats.js';
import { tableColumns } from './ListPage.jsx';
import pageStyles from './composedPage.module.css';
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

// Keeps the whole hash on hover when the cell cuts it.
function titledHash(row) {
    return row.tx_hash ? createElement('span', { title: row.tx_hash }, row.tx_hash) : '–';
}

function mempoolStatusCell() {
    return {
        label: 'Status',
        key: 'state',
        width: '10rem',
        render(row, index, { coin } = {}) {
            if (row.state !== 'confirmed_indexing') return 'Unconfirmed';
            return createElement(
                'a',
                {
                    href: `/${coin}/block/${encodeURIComponent(row.block_index)}`,
                },
                `Block ${int(row.block_index)}`,
            );
        },
    };
}

function mergeMempoolResponses(mempool, pending) {
    const confirmed = rowsFromResponse(pending).map((row) => ({
        ...row,
        state: 'confirmed_indexing',
        first_seen: row.block_time,
    }));
    const unconfirmed = rowsFromResponse(mempool).map((row) => ({
        ...row,
        state: 'unconfirmed',
    }));
    return {
        data: [...confirmed, ...unconfirmed],
        total: countFromResponse(pending) + countFromResponse(mempool),
    };
}

const mempoolSources = [Object.freeze({
    key: 'mempool',
    endpoint: 'mempool',
    pending: true,
    title: 'Unconfirmed Actions',
    columns: Object.freeze([
        mempoolStatusCell(),
        timeCell('Time', 'first_seen'),
        { ...actionCell('Action'), width: '8rem' },
        { ...addressCell('Source', 'source'), width: '14rem' },
        // Takes the width the other columns leave.
        { ...pendingDetailsCell('Details'), width: undefined },
        { ...textCell('Transaction', 'tx_hash'), width: '9rem', render: titledHash },
        { ...viewCell(), width: '6rem' },
    ]),
})];

export const configs = Object.freeze([
    Object.freeze({
        path: 'governance',
        title: 'Governance',
        description: 'Token polls and network parameter proposals are separate governance systems.',
        sources: Object.freeze(governanceSources),
        landing: Object.freeze({
            load: loadGovernanceStats,
            Body: GovernanceLanding,
            listTitle: 'Polls and proposals',
            listSub: ({ coin }) => `${chainName(coin)} (${coin}), newest first`,
        }),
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

// Reads one page of the mempool, without the compact view where a server lacks it.
function readMempool(client, coin, page, size) {
    const query = page > 1 ? { limit: size, page } : { limit: size };
    return client.read('mempool', { COIN: coin }, { query: { ...query, view: 'summary' } })
        .catch((error) => {
            if (error?.status !== 400 && error?.status !== 404) throw error;
            return client.read('mempool', { COIN: coin }, { query });
        });
}

// Reads the unconfirmed rows left over once a page has shown its block rows.
async function mempoolWindow(client, coin, size, offset, count, page, first) {
    if (count <= 0) return [];
    const from = Math.floor(offset / size) + 1;
    const skip = offset % size;
    const numbers = skip + count > size ? [from, from + 1] : [from];
    const bodies = await Promise.all(numbers.map((number) => (
        number === page ? first : readMempool(client, coin, number, size)
    )));
    return bodies.flatMap(rowsFromResponse).slice(skip, skip + count);
}

// One page of the merged list: rows already in a block first, then the unconfirmed ones.
async function mempoolPage(source, client, coin, page, size) {
    const results = await Promise.allSettled([
        readMempool(client, coin, page, size),
        source.pending ? loadPending(client, coin) : { data: [], total: 0 },
    ]);
    if (results.every(({ status }) => status === 'rejected')) throw results[0].reason;
    const [mempool, pending] = results.map((result) => (
        result.status === 'fulfilled' ? result.value : { data: [], total: 0 }
    ));
    const blockRows = rowsFromResponse(pending);
    const start = (page - 1) * size;
    const shown = blockRows.slice(start, start + size);
    const rows = results[0].status === 'fulfilled' ? await mempoolWindow(client, coin, size,
        Math.max(0, start - blockRows.length), size - shown.length, page, mempool) : [];
    return mergeMempoolResponses(
        { data: rows, total: countFromResponse(mempool) },
        { data: shown, total: countFromResponse(pending) },
    );
}

function sourceRequest(source, client, coin, page, size) {
    if (source.endpoint === 'mempool') return mempoolPage(source, client, coin, page, size);
    return client.read(source.endpoint, { COIN: coin }, { query: { limit: PAGE_SIZE } });
}

function useSourceResponses(pageConfig, client, coin, attempt, page, size) {
    const [state, setState] = useState(() => initialSources(pageConfig));

    useEffect(() => {
        let active = true;
        setState((current) => Object.fromEntries(pageConfig.sources.map(({ key }) => [key, {
            response: current[key]?.response ?? null,
            error: null,
            loading: true,
        }])));

        pageConfig.sources.forEach((source) => {
            sourceRequest(source, client, coin, page, size).then(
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
    }, [attempt, client, coin, pageConfig, page, size]);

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

// Draws a table between the pager bars every other list carries.
function Paged({ paging, result, children }) {
    const top = useRef(null);
    const total = result.response ? countFromResponse(result.response) : 0;
    if (!paging || !(total > 0)) return children;
    const state = pagerState(total, paging.page, paging.size);
    const selectBottom = (next) => {
        top.current?.parentElement?.scrollIntoView?.({ block: 'start' });
        paging.onPage(next);
    };
    return createElement(
        'div',
        null,
        createElement('span', { ref: top, className: listStyles.panelTop, 'aria-hidden': 'true' }),
        createElement(PagingBar, { state, total, onPage: paging.onPage }),
        createElement('div', { className: listStyles.tableWrapper }, children),
        createElement(PagingBar, { state, total, onPage: selectBottom }),
    );
}

function SourceTable({ coin, source, result, paging }) {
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
            ? createElement(Paged, { paging, result }, createElement(DataTable, {
                className: source.key === 'mempool' ? pageStyles.mempoolTable : '',
                columns: source.columns,
                rows,
                context: { coin, list: source.key },
            }))
            : null,
    );
}

export function ComposedPage({
    client = defaultClient,
    coin,
    network,
    path,
    config,
    liveFeed,
    pageConfig = config?.path ? config : composedConfig(path),
}) {
    const [attempt, setAttempt] = useState(0);
    const refresh = useCallback(() => setAttempt((value) => value + 1), []);
    const scheduleRefresh = useCoalescedRefresh(refresh);
    const liveChannel = pageConfig?.path === 'mempool' ? 'mempool' : null;
    useLiveChannel(coin, liveChannel, null, scheduleRefresh, liveFeed);
    // The mempool is paged under the rows-per-page setting, its page kept in the URL.
    const size = listPageSize(usePreference('rows'));
    const [page, setPage] = useUrlPage(size);
    const results = useSourceResponses(pageConfig ?? EMPTY_CONFIG, client, coin, attempt, page, size);
    const mempool = results.mempool;
    const pages = mempool?.response && !mempool.loading
        ? Math.max(1, Math.ceil(countFromResponse(mempool.response) / size)) : null;
    useEffect(() => {
        if (pages !== null && page > pages) setPage(pages);
    }, [page, pages, setPage]);
    const hasConfirmedRows = pageConfig?.path === 'mempool'
        && rowsFromResponse(results.mempool?.response)
            .some((row) => row.state === 'confirmed_indexing');
    useLiveRefreshPolling({
        active: hasConfirmedRows,
        coin,
        feed: liveFeed,
        refresh: scheduleRefresh,
    });
    const landing = pageConfig?.landing;
    const landingLoad = landing?.load;
    const [landingState, setLandingState] = useState({
        data: null,
        error: null,
        loading: Boolean(landingLoad),
    });

    useEffect(() => {
        if (!landingLoad) return undefined;
        let active = true;
        setLandingState({ data: null, error: null, loading: true });
        const request = landingLoad({ client, coin, network });
        Promise.resolve(request).then(
            (data) => {
                if (active) setLandingState({ data, error: null, loading: false });
            },
            (error) => {
                if (active) setLandingState({ data: null, error, loading: false });
            },
        );
        return () => { active = false; };
    }, [client, coin, network]);

    if (!pageConfig) return null;
    const tableClassName = [
        pageConfig.sources.length > 1 ? homeStyles.lists : '',
        landing ? pageStyles.tables : '',
    ].filter(Boolean).join(' ');
    const landingProps = {
        ...landingState,
        coin,
        network,
        sources: results,
    };
    const listSub = typeof landing?.listSub === 'function'
        ? landing.listSub({ coin, network, data: landingState.data })
        : landing?.listSub;
    const Body = landing?.Body;

    return createElement(
        'main',
        {
            className: `${homeStyles.main} ${landing ? pageStyles.landing : ''}`.trim(),
        },
        createElement(HeaderLine, {
            title: pageConfig.title,
            sub: `${chainLine(coin, network)} · ${pageConfig.description}`,
        }),
        landing ? createElement(Body, landingProps) : null,
        landing ? createElement(
            'div',
            { className: pageStyles.listHeading },
            createElement(
                'h2',
                { id: 'composed-section-title', className: pageStyles.listTitle },
                landing.listTitle,
            ),
            listSub !== null && listSub !== undefined && listSub !== ''
                ? createElement('div', { className: pageStyles.listSub }, listSub)
                : null,
        ) : null,
        landing ? null : createElement(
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
            {
                className: tableClassName,
                role: landing ? 'region' : undefined,
                'aria-labelledby': landing ? 'composed-section-title' : undefined,
            },
            pageConfig.sources.map((source) => createElement(SourceTable, {
                key: source.key,
                coin,
                source,
                result: results[source.key],
                paging: source.key === 'mempool' ? { page, size, onPage: setPage } : null,
            })),
        ),
    );
}
