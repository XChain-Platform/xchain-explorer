// Copyright © 2025-2026 Dankest, LLC
// SPDX-License-Identifier: AGPL-3.0-or-later

import { useEffect, useRef, useState } from 'react';
import { EmptyState } from '@xchain-wallet/core/ui/EmptyState.jsx';

import { apiClient } from '../api/client.js';
import { CHAIN_LABELS, NETWORK_LABELS, baseOf } from '../api/networks.js';
import { viewCell } from '../lists/cells.jsx';
import { VIEW_LISTS } from '../lists/columns.js';
import { listQuery, pagerState } from '../lists/listPaging.js';
import { PagingBar } from '../lists/PagingBar.jsx';
import { countFromResponse, rowsFromResponse } from '../lists/useTabCounts.js';
import { DataTable } from '../parts/DataTable.jsx';
import { HeaderLine } from '../parts/HeaderLine.jsx';
import { Panel } from '../parts/Panel.jsx';
import { ago, amt, date, int, short } from '../parts/format.js';
import { PageState } from '../shell/PageState.jsx';
import { usePreference } from '../shell/preferences.js';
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

export function tableColumns(columns = []) {
    return columns.map((column) => {
        if (typeof column.render === 'function') return column;
        return {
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
    });
}

function chainLine(coin, network) {
    const chain = CHAIN_LABELS[baseOf(coin)] ?? coin;
    const networkName = NETWORK_LABELS[network] ?? network;
    return `${chain} (${coin}) · ${networkName}`;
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
    const [page, setPage] = useState(1);
    const [result, setResult] = useState(null);
    const [error, setError] = useState(null);
    const [loading, setLoading] = useState(Boolean(pageConfig));
    const panelTop = useRef(null);
    const endpoint = pageConfig?.endpoint;

    useEffect(() => {
        setPage(1);
        setResult(null);
        setError(null);
        setLoading(Boolean(endpoint));
    }, [coin, endpoint]);

    useEffect(() => {
        if (!endpoint) return undefined;
        let active = true;
        setError(null);
        setLoading(true);
        client.read(endpoint, { COIN: coin }, { query: listQuery(page, rowsPerPage) }).then(
            (response) => {
                if (active) {
                    setResult({
                        rows: rowsFromResponse(response),
                        total: countFromResponse(response),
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
    }, [client, coin, endpoint, page, rowsPerPage]);

    if (!pageConfig) return null;

    const Icon = pageConfig.icon;
    const total = result?.total ?? 0;
    const pager = pagerState(total, page, rowsPerPage);
    const mappedRows = pageConfig.mapRows
        ? pageConfig.mapRows(result?.rows ?? [])
        : result?.rows ?? [];
    const rows = mappedRows.slice(0, rowsPerPage);
    const columns = tableColumns(pageConfig.columns);
    if (hasTemplateViewColumn(pageConfig.path)) columns.push(viewCell());
    const tableContext = { coin, list: path, meta: result?.meta };
    Object.defineProperty(tableContext, 'network', { value: network });
    const selectBottomPage = (nextPage) => {
        panelTop.current?.parentElement?.scrollIntoView?.({ block: 'start' });
        setPage(nextPage);
    };

    return (
        <main className={styles.main}>
            <div id="list-page-title">
                <HeaderLine
                    mark={Icon ? <Icon className={styles.icon} aria-hidden="true" /> : null}
                    title={pageConfig.title}
                    sub={chainLine(coin, network)}
                />
            </div>
            <PageState loading={loading && result === null} error={error}>
                <Panel labelledBy="list-page-title" className={listStyles.listPanel}>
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
