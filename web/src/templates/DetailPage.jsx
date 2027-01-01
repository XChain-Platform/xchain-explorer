// Copyright © 2025-2026 Dankest, LLC
// SPDX-License-Identifier: AGPL-3.0-or-later

import {
    createElement, useCallback, useEffect, useMemo, useRef, useState,
} from 'react';

import { apiClient } from '../api/client.js';
import { ListTab } from '../lists/ListTab.jsx';
import { viewCell } from '../lists/cells.jsx';
import { TabBar } from '../parts/TabBar.jsx';
import { useUrlTab } from '../shell/urlState.js';
import { PageState } from '../shell/PageState.jsx';
import { useCoalescedRefresh } from '../live/useCoalescedRefresh.js';
import { useLiveRefreshPolling } from '../live/useLiveRefreshPolling.js';
import styles from './detailPage.module.css';
import { DetailHeader } from './DetailHeader.jsx';
import { detailConfig } from './detailRegistry.js';
import {
    configuredDetailTabs,
    detailRequestParams,
    detailTabKey,
    startDefaultTabPrefetch,
    startDetailHeaderRead,
} from './detailReads.js';

export { DetailHeader };

function tabColumns(tab) {
    const columns = tab.columns ?? [];
    if (columns.some(({ key }) => key === 'view')) return columns;
    const hasTarget = columns.some(({ key }) => (
        key === 'action_index' || key === 'tx_hash'
    ));
    return tab.view === true || hasTarget ? [...columns, viewCell()] : columns;
}

function DetailTabs({ query, pageConfig, params, client, record, verify, prefetch }) {
    const tabs = useMemo(() => configuredDetailTabs(pageConfig), [pageConfig]);
    const preferred = typeof pageConfig.defaultTab === 'function'
        ? pageConfig.defaultTab(record, verify)
        : detailTabKey(tabs[0] ?? {});
    const [preferredTab, setPreferredTab] = useState(preferred);
    // A tab the URL names wins over the page's preferred tab.
    const [selected, setSelected] = useUrlTab(preferredTab, tabs.map(detailTabKey));

    useEffect(() => {
        setPreferredTab(preferred);
    }, [pageConfig, preferred, query, tabs]);

    if (tabs.length === 0) return null;
    const tab = tabs.find((item) => detailTabKey(item) === selected) ?? tabs[0];

    return (
        <>
            <TabBar
                id="detail-tabs"
                panelId="detail-panel"
                items={tabs}
                value={detailTabKey(tab)}
                onChange={setSelected}
            />
            <ListTab
                id="detail-panel"
                labelledBy="detail-tabs"
                tab={tab}
                subject={pageConfig.type}
                params={params}
                columns={tabColumns(tab)}
                client={client}
                record={record}
                localRows={typeof tab.localRows === 'function'
                    ? tab.localRows(record, verify)
                    : null}
                mapRows={tab.mapRows}
                emptyTitle={tab.emptyTitle}
                emptyBody={tab.emptyBody}
                prefetch={prefetch}
            />
        </>
    );
}

export function DetailPage({
    client = apiClient,
    coin,
    type,
    query,
    config,
    pageConfig = config?.type ? config : detailConfig(type),
    liveFeed,
}) {
    const params = useMemo(() => (
        pageConfig ? detailRequestParams(pageConfig, coin, query) : null
    ), [coin, pageConfig, query]);
    const requestKey = JSON.stringify(params);
    const [revision, setRevision] = useState(0);
    const [verify, setVerify] = useState(null);
    const [state, setState] = useState({ data: null, error: null, loading: Boolean(pageConfig) });
    const prefetch = useRef(null);
    const refresh = useCallback(() => {
        if (!pageConfig || !params) return;
        startDetailHeaderRead(client, pageConfig, params).then(
            (next) => setState({ data: next, error: null, loading: false }),
            () => {},
        );
    }, [client, pageConfig, requestKey]);
    const scheduleRefresh = useCoalescedRefresh(refresh);
    const pending = pageConfig?.isPending?.(state.data) === true;
    useLiveRefreshPolling({
        active: pending,
        coin,
        feed: liveFeed,
        refresh: scheduleRefresh,
        openDelayMs: 30_000,
        repeatWhenOpen: true,
    });

    useEffect(() => {
        if (!pageConfig || !params) return undefined;
        let active = true;
        setVerify(null);
        setState({ data: null, error: null, loading: true });
        const headerRequest = startDetailHeaderRead(client, pageConfig, params);
        const tabPrefetch = startDefaultTabPrefetch(client, pageConfig, params);
        prefetch.current = tabPrefetch;
        headerRequest.then(
            (data) => {
                if (active) {
                    if (pageConfig.isPending?.(data) === true && prefetch.current === tabPrefetch) {
                        prefetch.current = null;
                    }
                    setState({ data, error: null, loading: false });
                }
            },
            (error) => {
                if (active) setState({ data: null, error, loading: false });
            },
        );
        return () => {
            active = false;
            if (prefetch.current === tabPrefetch) prefetch.current = null;
        };
    }, [client, pageConfig, requestKey, revision]);

    if (!pageConfig) return null;
    const model = state.data
        ? pageConfig.header(state.data, coin)
        : null;

    return (
        <main className={styles.main}>
            <PageState
                loading={state.loading}
                error={state.error}
                onRetry={() => setRevision((value) => value + 1)}
            >
                {model ? (
                    <>
                        {pageConfig.headerComponent
                            ? createElement(pageConfig.headerComponent, {
                                data: state.data,
                                coin,
                                client,
                                onVerify: setVerify,
                                onReload: refresh,
                            })
                            : <DetailHeader model={model} coin={coin} />}
                        {pending && pageConfig.pendingComponent
                            ? createElement(pageConfig.pendingComponent, {
                                coin,
                                client,
                                record: state.data,
                            })
                            : (
                                <DetailTabs
                                    query={query}
                                    pageConfig={pageConfig}
                                    params={params}
                                    client={client}
                                    record={state.data}
                                    verify={verify}
                                    prefetch={prefetch.current}
                                />
                            )}
                    </>
                ) : null}
            </PageState>
        </main>
    );
}
