// Copyright © 2025-2026 Dankest, LLC
// SPDX-License-Identifier: AGPL-3.0-or-later

import { createElement, useEffect, useMemo, useRef, useState } from 'react';

import { apiClient } from '../api/client.js';
import { ListTab } from '../lists/ListTab.jsx';
import { viewCell } from '../lists/cells.jsx';
import { Card } from '../parts/Card.jsx';
import { HeaderLine } from '../parts/HeaderLine.jsx';
import { SheetRows } from '../parts/SheetRows.jsx';
import { TabBar } from '../parts/TabBar.jsx';
import { useUrlTab } from '../shell/urlState.js';
import entityStyles from '../parts/entityHeader.module.css';
import { PageState } from '../shell/PageState.jsx';
import styles from './detailPage.module.css';
import { detailConfig } from './detailRegistry.js';
import {
    configuredDetailTabs,
    detailRequestParams,
    detailTabKey,
    startDefaultTabPrefetch,
    startDetailHeaderRead,
} from './detailReads.js';

function HeaderArt({ model }) {
    const content = model.art ?? (model.icon
        ? createElement(model.icon, { 'aria-hidden': true })
        : null);

    return (
        <div
            className={entityStyles.art}
            role={content ? 'img' : undefined}
            aria-label={content ? `${model.title} illustration` : undefined}
        >
            {content}
        </div>
    );
}

export function DetailHeader({ model }) {
    return (
        <Card className={entityStyles.card}>
            <div className={entityStyles.shell}>
                <HeaderArt model={model} />
                <div className={entityStyles.main}>
                    <HeaderLine
                        title={model.title}
                        sub={model.sub ?? model.subLine ?? model.subtitle}
                        actions={model.actions}
                        className={entityStyles.identity}
                    />
                    <div className={entityStyles.sheet}>
                        <SheetRows rows={model.left ?? model.leftRows ?? []} />
                        <SheetRows rows={model.right ?? model.rightRows ?? []} />
                    </div>
                </div>
            </div>
        </Card>
    );
}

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
}) {
    const params = useMemo(() => (
        pageConfig ? detailRequestParams(pageConfig, coin, query) : null
    ), [coin, pageConfig, query]);
    const requestKey = JSON.stringify(params);
    const [revision, setRevision] = useState(0);
    const [verify, setVerify] = useState(null);
    const [state, setState] = useState({ data: null, error: null, loading: Boolean(pageConfig) });
    const prefetch = useRef(null);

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
                if (active) setState({ data, error: null, loading: false });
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
                            })
                            : <DetailHeader model={model} />}
                        <DetailTabs
                            query={query}
                            pageConfig={pageConfig}
                            params={params}
                            client={client}
                            record={state.data}
                            verify={verify}
                            prefetch={prefetch.current}
                        />
                    </>
                ) : null}
            </PageState>
        </main>
    );
}
