// Copyright © 2025-2026 Dankest, LLC
// SPDX-License-Identifier: AGPL-3.0-or-later

import { useEffect, useMemo, useRef, useState } from 'react';
import { ChainBadge } from '@xchain-wallet/core/ui/ChainBadge.jsx';
import { EmptyState } from '@xchain-wallet/core/ui/EmptyState.jsx';

import { apiClient } from '../api/client.js';
import {
    CHAIN_LABELS,
    NETWORK_LABELS,
    baseOf,
    networkOf,
} from '../api/networks.js';
import { viewCell } from '../lists/cells.jsx';
import { VIEW_LISTS } from '../lists/columns.js';
import { listQuery, pagerState } from '../lists/listPaging.js';
import { loadMultiChainPage } from '../lists/multiChain.js';
import { PagingBar } from '../lists/PagingBar.jsx';
import { countFromResponse, rowsFromResponse } from '../lists/useTabCounts.js';
import { DataTable } from '../parts/DataTable.jsx';
import { HeaderLine } from '../parts/HeaderLine.jsx';
import { Panel } from '../parts/Panel.jsx';
import { ago, amt, date, int, short } from '../parts/format.js';
import { PageState } from '../shell/PageState.jsx';
import { chainCoins, usePreference } from '../shell/preferences.js';
import { chainDescriptor } from '../shell/SearchResults.jsx';
import listStyles from '../lists/listTab.module.css';
import { listConfig } from './listRegistry.js';
import styles from './listPage.module.css';

const FORMATTERS = Object.freeze({
    ago,
    amount: amt,
    amt,
    date,
    decimal: amt,
    int,
    integer: int,
    number: int,
    short,
    time: ago,
});

const SCOPED_VIEW_LISTS = new Set(['debits', 'credits', 'escrows', 'subtokens']);
const TEMPLATE_VIEW_LISTS = new Set([
    'actions',
    'dispenser_expires',
    'dispenser_closes',
    'dispenser_cancels',
    'dispenser_edits',
    'order_expires',
    'swap_expires',
    'order_cancels',
    'order_edits',
    'swap_cancels',
    'swap_edits',
    'tokens',
]);

function hasTemplateViewColumn(path) {
    if (TEMPLATE_VIEW_LISTS.has(path)) return true;
    if (SCOPED_VIEW_LISTS.has(path)) return false;
    return Object.values(VIEW_LISTS).some((lists) => lists.has(path));
}

function fieldValue(row, field) {
    if (typeof field === 'function') return field(row);
    return String(field).split('.').reduce((value, key) => value?.[key], row);
}

function formattedValue(column, value, row) {
    if (typeof column.format === 'function') return column.format(value, row);
    const formatter = FORMATTERS[column.format];
    if (formatter) return formatter(value);
    return value ?? '–';
}

function linkHref(link, value, row, context) {
    if (typeof link === 'function') return link(value, row, context);
    if (!link || value === null || value === undefined || value === '') return null;

    const coin = encodeURIComponent(context.coin);
    const encoded = encodeURIComponent(value);
    const template = String(link);
    if (template.includes('{')) {
        return template.replaceAll('{COIN}', coin).replaceAll('{VALUE}', encoded);
    }
    const page = template === 'transaction' ? 'tx' : template;
    return `/${coin}/${page}/${encoded}`;
}

function rowCoinContext(context, row) {
    return { ...context, coin: row.coin ?? context.coin, network: context.network };
}

function chainMarked(value, coin) {
    if (!coin) return value;
    return (
        <span style={{ display: 'inline-flex', alignItems: 'center', gap: '8px' }}>
            <ChainBadge descriptor={chainDescriptor(coin)} size="sm" />
            {value}
        </span>
    );
}

export function tableColumns(columns = [], { multiChain = false, markChain = false } = {}) {
    let chainColumn = -1;
    if (multiChain) {
        chainColumn = Math.max(0, columns.findIndex(({ label }) => label === 'Block'));
    } else if (markChain) {
        chainColumn = columns.findIndex(({ link }) => link === 'block');
        if (chainColumn === -1) {
            chainColumn = columns.findIndex(({ label }) => label === 'Block');
        }
    }

    return columns.map((column, columnIndex) => {
        const rendered = typeof column.render === 'function' ? column : {
            key: typeof column.field === 'string' ? column.field : column.label,
            label: column.label,
            numeric: column.numeric === true,
            render(row, _index, context) {
                const value = fieldValue(row, column.field);
                const shown = formattedValue(column, value, row);
                const href = linkHref(column.link, value, row, context);
                return href ? <a href={href}>{shown}</a> : shown;
            },
        };

        if (!multiChain && columnIndex !== chainColumn) return rendered;
        return {
            ...rendered,
            render(row, index, context) {
                const renderContext = multiChain ? rowCoinContext(context, row) : context;
                const value = rendered.render(row, index, renderContext);
                const coin = multiChain ? row.coin : context.coin;
                return columnIndex === chainColumn ? chainMarked(value, coin) : value;
            },
        };
    });
}

function chainLine(coin, network) {
    const chain = CHAIN_LABELS[baseOf(coin)] ?? coin;
    const networkName = NETWORK_LABELS[network] ?? network;
    return `${chain} (${coin}) · ${networkName}`;
}

function multiChainLine(coins, network) {
    const networkName = NETWORK_LABELS[network] ?? network;
    if (coins.length !== 1) return `All chains · ${networkName}`;

    const base = baseOf(coins[0]);
    const chain = CHAIN_LABELS[base] ?? base ?? coins[0];
    return `${chain} ${base ?? coins[0]} · ${networkName}`;
}

export function ListPage({
    coin,
    network,
    path,
    client = apiClient,
    config,
    pageConfig = config?.path ? config : listConfig(path),
}) {
    const rowsPerPage = usePreference('rows');
    const chainPreference = usePreference('chain');
    const [page, setPage] = useState(1);
    const [result, setResult] = useState(null);
    const [error, setError] = useState(null);
    const [loading, setLoading] = useState(Boolean(pageConfig));
    const [landingState, setLandingState] = useState({ data: null, error: null });
    const panelTop = useRef(null);
    const endpoint = pageConfig?.endpoint;
    const landing = pageConfig?.landing;
    const landingLoad = landing?.load;
    const landingNetwork = network ?? networkOf(coin);
    const multiChain = pageConfig?.multiChain === true && !coin;
    const coins = useMemo(
        () => (multiChain ? chainCoins(network) : []),
        [chainPreference, multiChain, network],
    );

    useEffect(() => {
        setPage(1);
        setResult(null);
        setError(null);
        setLoading(Boolean(endpoint));
    }, [chainPreference, coin, endpoint, multiChain, network]);

    useEffect(() => {
        if (!endpoint) return undefined;
        let active = true;
        setError(null);
        setLoading(true);
        const request = multiChain
            ? loadMultiChainPage(
                client,
                coins,
                endpoint,
                page,
                rowsPerPage,
                pageConfig.multiChainSort,
                pageConfig.mapRows,
            )
            : client.read(endpoint, { COIN: coin }, { query: listQuery(page, rowsPerPage) });
        request.then(
            (response) => {
                if (active) {
                    setResult({
                        rows: multiChain ? response.rows : rowsFromResponse(response),
                        total: multiChain ? response.total : countFromResponse(response),
                        meta: response?.meta,
                    });
                    setLoading(false);
                }
            },
            (reason) => {
                if (active) {
                    setError(reason);
                    setLoading(false);
                }
            },
        );
        return () => { active = false; };
    }, [client, coin, coins, endpoint, multiChain, page, rowsPerPage]);

    useEffect(() => {
        if (!landingLoad) return undefined;
        let active = true;
        setLandingState({ data: null, error: null });
        const request = landingLoad({
            client,
            network: landingNetwork,
            coin: coin ?? null,
            coins: multiChain ? coins : [coin],
        });
        Promise.resolve(request).then(
            (data) => {
                if (active) setLandingState({ data, error: null });
            },
            (reason) => {
                if (active) setLandingState({ data: null, error: reason });
            },
        );
        return () => { active = false; };
    }, [client, landingNetwork, coin, coins]);

    if (!pageConfig) return null;

    const Icon = pageConfig.icon;
    const total = result?.total ?? 0;
    const pager = pagerState(total, page, rowsPerPage);
    const mappedRows = !multiChain && pageConfig.mapRows
        ? pageConfig.mapRows(result?.rows ?? [])
        : result?.rows ?? [];
    const rows = mappedRows.slice(0, rowsPerPage);
    const sourceColumns = [...pageConfig.columns];
    if (hasTemplateViewColumn(pageConfig.path)) sourceColumns.push(viewCell());
    const columns = tableColumns(sourceColumns, { markChain: true, multiChain });
    const tableContext = { coin, list: path, meta: result?.meta };
    Object.defineProperty(tableContext, 'network', { value: network });
    const landingContext = {
        coin: coin ?? null,
        network: landingNetwork,
        coins: multiChain ? coins : [coin],
    };
    const landingProps = { ...landingState, ...landingContext };
    const listSub = typeof landing?.listSub === 'function'
        ? landing.listSub({ ...landingContext, ...landingState })
        : landing?.listSub;
    const hasListTitle = typeof landing?.listTitle === 'string' && landing.listTitle !== '';
    const selectBottomPage = (nextPage) => {
        panelTop.current?.parentElement?.scrollIntoView?.({ block: 'start' });
        setPage(nextPage);
    };

    const Actions = landing?.Actions;
    const Body = landing?.Body;

    return (
        <main className={`${styles.main} ${landing ? styles.landing : ''}`.trim()}>
            <div id="list-page-title">
                <HeaderLine
                    mark={Icon ? <Icon className={styles.icon} aria-hidden="true" /> : null}
                    title={pageConfig.title}
                    sub={multiChain ? multiChainLine(coins, network) : chainLine(coin, network)}
                    actions={Actions ? [<Actions key="landing-actions" {...landingProps} />] : []}
                />
            </div>
            {Body ? <Body {...landingProps} /> : null}
            {hasListTitle ? (
                <div className={styles.listHeading}>
                    <h2 id="list-section-title" className={styles.listTitle}>
                        {landing.listTitle}
                    </h2>
                    {listSub !== null && listSub !== undefined && listSub !== '' ? (
                        <div className={styles.listSub}>{listSub}</div>
                    ) : null}
                </div>
            ) : null}
            <PageState loading={loading && result === null} error={error}>
                <Panel
                    labelledBy={hasListTitle ? 'list-section-title' : 'list-page-title'}
                    className={listStyles.listPanel}
                >
                    <span ref={panelTop} className={listStyles.panelTop} aria-hidden="true" />
                    {!loading && total === 0 ? (
                        <EmptyState
                            title={`No ${pageConfig.title.toLowerCase()}`}
                            body="There are no records in this list."
                        />
                    ) : null}
                    {!error && total > 0 && result ? (
                        <>
                            <PagingBar state={pager} total={total} onPage={setPage} />
                            <div
                                className={listStyles.tableWrapper}
                                aria-busy={loading ? 'true' : undefined}
                            >
                                <DataTable
                                    columns={columns}
                                    rows={rows}
                                    context={tableContext}
                                />
                            </div>
                            <PagingBar state={pager} total={total} onPage={selectBottomPage} />
                        </>
                    ) : null}
                </Panel>
            </PageState>
        </main>
    );
}
