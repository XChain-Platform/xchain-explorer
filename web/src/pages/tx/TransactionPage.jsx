// Copyright © 2025–2026 Dankest, LLC
// Based on XChain Platform by Dankest, LLC – https://dankest.llc
//
// SPDX-License-Identifier: AGPL-3.0-or-later
//
// This file is part of XChain Platform. Licensed under the GNU Affero
// General Public License v3.0 or later; see LICENSE.md. A commercial
// license (without AGPL source-disclosure terms) is available -
// contact legal@dankest.llc.

import { useCallback, useEffect, useRef, useState } from 'react';
import { Cpu, List } from 'lucide-react';
import { AddressText } from '@xchain-wallet/core/ui/AddressText.jsx';
import { ActionIcon } from '../../actions/ActionIcon.jsx';
import { ActionDetails } from '../../actions/ActionDetails.jsx';
import { actionDetails } from '../../actions/details/index.js';
import { apiClient } from '../../api/client.js';
import { baseOf } from '../../api/networks.js';
import { PageLink } from '../../links/FieldLink.jsx';
import { addressPage } from '../../lists/addressHref.js';
import { listPageSize, pagerState } from '../../lists/listPaging.js';
import { PagingBar } from '../../lists/PagingBar.jsx';
import listStyles from '../../lists/listTab.module.css';
import { Amount } from '../../money/Amount.jsx';
import { Card } from '../../parts/Card.jsx';
import { chainField } from '../../parts/chainField.jsx';
import { DataTable } from '../../parts/DataTable.jsx';
import { HeaderLine } from '../../parts/HeaderLine.jsx';
import { Panel } from '../../parts/Panel.jsx';
import { SheetRows } from '../../parts/SheetRows.jsx';
import { TabBar } from '../../parts/TabBar.jsx';
import { useUrlPage, useUrlTab } from '../../shell/urlState.js';
import { Tag } from '../../parts/Tag.jsx';
import { ago, amt, date, int, shiftDecimal } from '../../parts/format.js';
import entityStyles from '../../parts/entityHeader.module.css';
import partStyles from '../../parts/parts.module.css';
import { PageState } from '../../shell/PageState.jsx';
import { reduceTxLifecycle } from '../../live/txLifecycle.js';
import { useCoalescedRefresh } from '../../live/useCoalescedRefresh.js';
import { useLiveChannel } from '../../live/useLiveChannel.js';
import { useLiveRefreshPolling } from '../../live/useLiveRefreshPolling.js';
import { getPreference } from '../../shell/preferences.js';
import addressStyles from '../address/address.module.css';
import { loadTransaction, loadTransactionPayload } from './loadTransaction.js';
import { PendingPayload } from '../mempool/pendingDetails.jsx';
import { PendingTransaction } from './PendingTransaction.jsx';
import { actionRows, technicalRows } from './txCards.js';
import { txHeaderRows } from './txHeaderRows.js';
import styles from './tx.module.css';

const TABS = Object.freeze([
    { key: 'actions', label: 'Actions', icon: List },
    { key: 'technical', label: 'Technical data', icon: Cpu },
]);

function label(value) {
    const text = String(value ?? '');
    return text ? text.charAt(0).toUpperCase() + text.slice(1) : '';
}

function StatusTag({ value }) {
    return <Tag ok={String(value).toLowerCase() === 'valid'}>{label(value)}</Tag>;
}

function AddressLink({ coin, value }) {
    if (!value) return null;
    const href = addressPage(value, coin);
    if (!href) return <AddressText address={String(value)} />;
    return (
        <a
            className={styles.address}
            href={href}
            title={String(value)}
            style={{ display: 'block', minWidth: 0 }}
        >
            <AddressText address={String(value)} />
        </a>
    );
}

function RowValue({ client, coin, network, now, row, tx }) {
    if (row.kind === 'action') {
        return <PageLink kind="action" value={row.value} coin={coin}>{int(row.value)}</PageLink>;
    }
    if (row.name === 'tick') {
        return <PageLink kind="token" value={row.value} coin={coin}>{String(row.value)}</PageLink>;
    }
    if (row.kind === 'status') return <StatusTag value={row.value} />;
    if (row.kind === 'time') {
        return <>{date(row.value)} <span className={styles.muted}>({ago(row.value, now)})</span></>;
    }
    if (row.kind === 'address') return <AddressLink coin={coin} value={row.value} />;
    if (row.kind === 'fee') return <>{amt(row.value.amount)} <PageLink kind="token" value={row.value.tick} coin={coin}>{row.value.tick}</PageLink></>;
    if (row.kind === 'networkFee') return <>{amt(shiftDecimal(row.value, -8))} {baseOf(coin)}</>;
    if (row.kind === 'gas') return <>{int(row.value.used)} of {int(row.value.limit)}</>;
    if (row.kind === 'int') {
        if (row.label === 'Block') {
            return <a href={`/${coin}/block/${encodeURIComponent(row.value)}`}>{int(row.value)}</a>;
        }
        return int(row.value);
    }
    if (row.kind === 'amount' && row.label === 'Fee Native Coin Amount') {
        return (
            <Amount
                amount={row.value}
                unit={network?.coin?.symbol}
                coin={network?.coin}
            />
        );
    }
    if (row.kind === 'amount') return amt(row.value);
    if (row.kind === 'payload') return (
        <PendingPayload
            value={row.value}
            length={tx?.tx_data_length}
            load={client && tx?.tx_hash
                ? () => loadTransactionPayload(client, coin, tx.tx_hash)
                : null}
        />
    );
    return String(row.value ?? '');
}

function renderedRows(rows, coin, network, now, client = null, tx = null) {
    const context = { coin, network, now, client, tx };
    return rows.map((row) => ({
        label: row.label,
        value: <RowValue {...context} row={row} />,
    }));
}

function TransactionHeader({ client, coin, network, now, primary, tx, confirmations }) {
    const { left, right } = txHeaderRows(tx, primary, coin);
    const tags = [
        <Tag key="confirmations">{int(confirmations)} confirmations</Tag>,
    ];
    return (
        <Card className={entityStyles.card}>
            <div className={entityStyles.shell}>
                <div className={`${entityStyles.art} ${styles.art}`} role="img" aria-label="Transaction">
                    <ActionIcon action={primary} aria-hidden="true" />
                </div>
                <div className={entityStyles.main}>
                    <HeaderLine
                        title="Transaction"
                        tags={tags}
                        sub={<span className={styles.hash}>{tx.tx_hash}</span>}
                        className={`${entityStyles.identity} ${styles.txIdentity}`}
                    />
                    <div className={entityStyles.sheet}>
                        <SheetRows rows={[
                            { label: 'Blockchain', value: chainField(coin, network?.coin?.name) },
                            ...renderedRows(left, coin, network, now),
                        ]} />
                        <SheetRows rows={renderedRows(right, coin, network, now, client, tx)} />
                    </div>
                </div>
            </div>
        </Card>
    );
}

function lifecycleName(data) {
    if (data?.state ?? data?.lifecycle?.state) return data.state ?? data.lifecycle.state;
    if (data?.tx) return 'indexed';
    return 'unknown';
}

function frameLifecycle(current, transition, frame, hash) {
    if (transition.state === 'indexed' || frame.type === 'MEMPOOL_REMOVED') return current;
    const previous = current.data?.lifecycle ?? {};
    const lifecycle = {
        ...previous,
        ...(frame.data ?? {}),
        tx_hash: frame.data?.tx_hash ?? previous.tx_hash ?? hash,
        state: transition.state,
    };
    return {
        ...current,
        data: {
            miss: false,
            state: transition.state,
            lifecycle,
            network: current.data?.network ?? null,
        },
        error: null,
        loading: false,
    };
}

function actionDetailSegments(row, coin) {
    const segments = actionDetails(row.action, row.info, coin);
    if (row.emittedBy === null) return segments;
    return [
        ...segments,
        { text: '. Emitted by EXECUTE #' },
        { action_index: row.emittedBy },
        { text: '.' },
    ];
}

function actionHref(coin, index) {
    return `/${coin}/action/${encodeURIComponent(index)}`;
}

function ActionsPanel({ coin, primary, tx }) {
    const rows = actionRows(tx, primary);
    const size = listPageSize(getPreference('rows'));
    const [page, setPage] = useUrlPage(size);
    const cardTop = useRef(null);
    const state = pagerState(rows.length, page);
    const selectBottomPage = (nextPage) => {
        cardTop.current?.parentElement?.scrollIntoView?.({ block: 'start' });
        setPage(nextPage);
    };
    const columns = [
        {
            label: 'Index', key: 'index', numeric: true, width: '6rem', render: (row) => (
                row.index === null || row.index === undefined || row.index === ''
                    ? int(row.index)
                    : <a href={actionHref(coin, row.index)}>{int(row.index)}</a>
            ),
        },
        {
            label: 'Action', key: 'action', width: '13rem', render: (row) => (
                <Tag>{row.action}</Tag>
            ),
        },
        {
            label: 'Detail', key: 'detail', wrap: true, width: '26rem', render: (row) => (
                <ActionDetails coin={coin} segments={actionDetailSegments(row, coin)} />
            ),
        },
        {
            label: 'Status', key: 'status', width: '7rem', render: (row) => (
                <StatusTag value={row.status} />
            ),
        },
        {
            label: 'View', key: 'view', align: 'right', width: '7rem', render: (row) => (
                row.index === null || row.index === undefined || row.index === ''
                    ? null
                    : (
                        <a
                            aria-label={`View action ${row.index}`}
                            className={partStyles.viewButton}
                            href={actionHref(coin, row.index)}
                        >
                            View
                        </a>
                    )
            ),
        },
    ];
    return (
        <Panel id="tx-panel" labelledBy="tx-tabs" className={listStyles.listPanel}>
            <span ref={cardTop} className={listStyles.panelTop} aria-hidden="true" />
            <PagingBar state={state} total={rows.length} onPage={setPage} />
            <div className={listStyles.tableWrapper}>
                <DataTable
                    className={styles.actionsTable}
                    columns={columns}
                    rows={rows.slice((state.page - 1) * size, state.page * size)}
                    rowKey="index"
                />
            </div>
            <PagingBar state={state} total={rows.length} onPage={selectBottomPage} />
        </Panel>
    );
}

function TechnicalPanel({ client, coin, network, now, primary, tx }) {
    return (
        <Panel id="tx-panel" labelledBy="tx-tabs" className={styles.technical}>
            <SheetRows rows={technicalRows(tx, primary).map((row) => ({
                label: row.label,
                value: <RowValue client={client} coin={coin} network={network} now={now} row={row} tx={tx} />,
            }))} />
        </Panel>
    );
}

function TransactionTabs({ client, coin, network, now, primary, tx }) {
    const [selected, setSelected] = useUrlTab('actions', TABS.map(({ key }) => key));
    const counts = { actions: tx.actions?.length ?? 0 };
    return (
        <>
            <TabBar
                id="tx-tabs"
                panelId="tx-panel"
                items={TABS}
                value={selected}
                onChange={setSelected}
                counts={counts}
            />
            {selected === 'actions'
                ? <ActionsPanel coin={coin} primary={primary} tx={tx} />
                : <TechnicalPanel client={client} coin={coin} network={network} now={now} primary={primary} tx={tx} />}
        </>
    );
}

function TransactionContent({ client, coin, data, now }) {
    const { confirmations, network, primary, tx } = data;
    return (
        <>
            <TransactionHeader
                client={client}
                coin={coin}
                network={network}
                now={now}
                primary={primary}
                tx={tx}
                confirmations={confirmations}
            />
            <TransactionTabs client={client} coin={coin} network={network} now={now} primary={primary} tx={tx} />
        </>
    );
}

export function TransactionPage({
    client = apiClient,
    coin,
    data = null,
    hash = null,
    id = null,
    liveFeed,
    now = Math.floor(Date.now() / 1000),
}) {
    const transactionHash = hash ?? id ?? data?.tx?.tx_hash ?? data?.lifecycle?.tx_hash;
    const [state, setState] = useState(() => ({ data, error: null, loading: data === null }));
    const stateRef = useRef(state);
    stateRef.current = state;

    const refresh = useCallback(() => {
        loadTransaction(client, coin, transactionHash).then(
            (result) => setState((current) => {
                if (result.miss && current.data && !current.data.miss) {
                    return { ...current, error: null, loading: false };
                }
                return { data: result, error: null, loading: false };
            }),
            (error) => setState((current) => (
                current.data && !current.data.miss
                    ? { ...current, loading: false }
                    : { data: null, error, loading: false }
            )),
        );
    }, [client, coin, transactionHash]);
    const scheduleRefresh = useCoalescedRefresh(refresh);
    const onLiveFrame = useCallback((frame) => {
        const current = stateRef.current;
        const transition = reduceTxLifecycle(lifecycleName(current.data), frame, transactionHash);
        if (transition.state !== lifecycleName(current.data)) {
            setState(frameLifecycle(current, transition, frame, transactionHash));
        }
        if (transition.reread) scheduleRefresh();
    }, [scheduleRefresh, transactionHash]);
    useLiveChannel(coin, 'mempool', null, onLiveFrame, liveFeed);
    const lifecycle = state.data?.lifecycle;
    const lifecycleState = lifecycleName(state.data);
    const waitClearsAt = lifecycle?.indexer?.wait_clears_at;
    const waitDeadline = waitClearsAt ? new Date(waitClearsAt).getTime() : null;
    const confirmedIndexing = lifecycleState === 'confirmed_indexing';
    const indexedUnread = lifecycleState === 'indexed' && !state.data?.tx;
    const recentIndexed = lifecycleState === 'indexed'
        && state.data?.tx
        && Number(state.data?.confirmations) <= 6;
    const retrying = ['dropped', 'unknown', 'unavailable'].includes(lifecycleState);
    // Live frames cover XChain actions only, so these states read on a timer too.
    const moving = lifecycleState === 'unconfirmed'
        || (lifecycleState === 'confirmed' && Number(lifecycle?.confirmations) <= 6);
    useLiveRefreshPolling({
        active: lifecycleState === 'unconfirmed' || confirmedIndexing || indexedUnread
            || recentIndexed || retrying || moving,
        coin,
        feed: liveFeed,
        refresh: scheduleRefresh,
        openAtMs: confirmedIndexing && Number.isFinite(waitDeadline) ? waitDeadline : null,
        openDelayMs: indexedUnread || retrying
            ? 5_000
            : recentIndexed || moving ? 30_000
            : confirmedIndexing && !Number.isFinite(waitDeadline) ? 30_000 : null,
        repeatWhenOpen: indexedUnread || recentIndexed || retrying || moving
            || (confirmedIndexing && !Number.isFinite(waitDeadline)),
    });

    useEffect(() => {
        if (data !== null) {
            setState({ data, error: null, loading: false });
            return undefined;
        }
        let active = true;
        setState({ data: null, error: null, loading: true });
        loadTransaction(client, coin, transactionHash).then(
            (result) => { if (active) setState({ data: result, error: null, loading: false }); },
            (error) => { if (active) setState({ data: null, error, loading: false }); },
        );
        return () => { active = false; };
    }, [client, coin, data, transactionHash]);

    return (
        <main className={`${addressStyles.page} ${styles.main}`}>
            <PageState
                loading={state.loading}
                notFound={state.data?.miss === true}
                notFoundHeading="No XChain action found"
                notFoundTitle="XChain has no record of an action in this transaction. It may be an ordinary transaction, or the hash may be mistyped."
                error={state.error}
            >
                {state.data && !state.data.miss
                    ? state.data.tx
                        ? <TransactionContent client={client} coin={coin} data={state.data} now={now} />
                        : (
                            <PendingTransaction
                                client={client}
                                coin={coin}
                                now={now}
                                state={state.data.lifecycle}
                            />
                        )
                    : null}
            </PageState>
        </main>
    );
}
