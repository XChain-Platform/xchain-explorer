// Copyright (c) 2025-2026 Dankest, LLC
// SPDX-License-Identifier: AGPL-3.0-or-later

import { useCallback, useEffect, useRef, useState } from 'react';

import { baseOf, CHAIN_LABELS } from '../../api/networks.js';
import { listPageSize, pagerState } from '../../lists/listPaging.js';
import listStyles from '../../lists/listTab.module.css';
import { PagingBar } from '../../lists/PagingBar.jsx';
import { Card } from '../../parts/Card.jsx';
import { DataTable } from '../../parts/DataTable.jsx';
import { HeaderLine } from '../../parts/HeaderLine.jsx';
import { StatCard } from '../../parts/StatCard.jsx';
import { int } from '../../parts/format.js';
import { useCoalescedRefresh } from '../../live/useCoalescedRefresh.js';
import { useLiveChannel } from '../../live/useLiveChannel.js';
import { useLiveRefreshPolling } from '../../live/useLiveRefreshPolling.js';
import homeStyles from '../home/home.module.css';
import { chainCoins, usePreference } from '../../shell/preferences.js';
import pageStyles from '../../templates/composedPage.module.css';
import { ALL_CHAINS_MEMPOOL_COLUMNS, MEMPOOL_DESCRIPTION } from './mempoolConfig.jsx';
import { defaultMempoolClient, WINDOW_ROWS } from './mempoolData.js';
import { useAllMempool } from './useAllMempool.js';
import { multiChainLine } from '../../templates/ListPage.jsx';

// A pushed event re-reads every chain, so bursts are held to one read per interval;
// a backlog needs several requests a chain and waits longer.
const REFRESH_MS = 10_000;
const BACKLOG_REFRESH_MS = 30_000;
const WINDOW_PAGE_ROWS = 100;

function ChainRefresh({ active, coin, liveFeed, refresh }) {
    useLiveChannel(coin, 'mempool', null, refresh, liveFeed);
    useLiveRefreshPolling({ active, coin, feed: liveFeed, refresh });
    return null;
}

const chainName = (coin) => CHAIN_LABELS[baseOf(coin)] ?? coin;

function ChainNotes({ capped, missing }) {
    return (
        <>
            {missing.map((coin) => (
                <p key={coin} role="status">{`${chainName(coin)} is unavailable.`}</p>
            ))}
            {capped.map((coin) => (
                <p key={coin} role="status">
                    {`${chainName(coin)} has more waiting than the ${int(WINDOW_ROWS)} listed here.`}
                </p>
            ))}
        </>
    );
}

function MempoolTable({ loading, page, rows, size, total, turnPage }) {
    const top = useRef(null);
    const state = pagerState(total, page, size);
    const selectBottom = (next) => {
        top.current?.parentElement?.scrollIntoView?.({ block: 'start' });
        turnPage(next);
    };
    const table = (
        <div className={listStyles.tableWrapper} aria-busy={loading ? 'true' : undefined}>
            <DataTable
                className={pageStyles.mempoolTable}
                columns={ALL_CHAINS_MEMPOOL_COLUMNS}
                rows={rows}
                context={{ coin: null, list: 'mempool' }}
            />
        </div>
    );
    if (!(total > 0)) return table;
    return (
        <>
            <span ref={top} className={listStyles.panelTop} aria-hidden="true" />
            <PagingBar state={state} total={total} onPage={turnPage} />
            {table}
            <PagingBar state={state} total={total} onPage={selectBottom} />
        </>
    );
}

export function AllChainsMempoolPage({
    client = defaultMempoolClient,
    liveFeed,
    network,
}) {
    const [attempt, setAttempt] = useState(0);
    const refresh = useCallback(() => setAttempt((value) => value + 1), []);
    const [backlog, setBacklog] = useState(false);
    const scheduleRefresh = useCoalescedRefresh(refresh, backlog ? BACKLOG_REFRESH_MS : REFRESH_MS);
    const size = listPageSize(usePreference('rows'));
    usePreference('chain');
    const coins = chainCoins(network);
    const { capped, error, loading, missing, page, read, rows, total, turnPage } = useAllMempool(
        client, coins, size, attempt,
    );
    useEffect(() => setBacklog(total > WINDOW_PAGE_ROWS), [total]);
    const active = new Set(rows
        .filter((row) => row.state === 'confirmed_indexing').map((row) => row.coin));
    return (
        <main className={homeStyles.main}>
            {coins.map((coin) => <ChainRefresh key={coin} active={active.has(coin)}
                coin={coin} liveFeed={liveFeed} refresh={scheduleRefresh} />)}
            <HeaderLine title="Mempool"
                sub={`${multiChainLine(coins, network)} · ${MEMPOOL_DESCRIPTION.replace('this coin\'s', 'each coin\'s')}`} />
            <section className={homeStyles.stats} aria-label="Mempool statistics"
                style={{ gridTemplateColumns: 'repeat(1, minmax(0, 1fr))' }}>
                <StatCard className={homeStyles.stat} label="Unconfirmed Actions"
                    value={loading && !read ? 'Loading' : int(total)} />
            </section>
            <Card title="Unconfirmed Actions" className={homeStyles.listCard}>
                {error ? <p role="alert">This data could not be loaded.</p> : null}
                <ChainNotes capped={capped} missing={missing} />
                <MempoolTable loading={loading} page={page} rows={rows} size={size}
                    total={total} turnPage={turnPage} />
            </Card>
        </main>
    );
}
