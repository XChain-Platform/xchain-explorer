// Copyright © 2025-2026 Dankest, LLC
// Based on XChain Platform by Dankest, LLC - https://dankest.llc
//
// SPDX-License-Identifier: AGPL-3.0-or-later
//
// This file is part of XChain Platform. Licensed under the GNU Affero
// General Public License v3.0 or later; see LICENSE.md. A commercial
// license (without AGPL source-disclosure terms) is available -
// contact legal@dankest.llc.

import { summaryRows } from '../mempool/decodedAction.js';
import { useEffect, useRef, useState } from 'react';
import { AddressText } from '@xchain-wallet/core/ui/AddressText.jsx';
import { ActionIcon } from '../../actions/ActionIcon.jsx';
import { AmountOf } from '../../links/FieldLink.jsx';
import { addressPage } from '../../lists/addressHref.js';
import { listPageSize, pagerState } from '../../lists/listPaging.js';
import { PagingBar } from '../../lists/PagingBar.jsx';
import { Card } from '../../parts/Card.jsx';
import { chainField } from '../../parts/chainField.jsx';
import { DataTable } from '../../parts/DataTable.jsx';
import { HeaderLine } from '../../parts/HeaderLine.jsx';
import { Panel } from '../../parts/Panel.jsx';
import { SheetRows } from '../../parts/SheetRows.jsx';
import { Tag } from '../../parts/Tag.jsx';
import { ago, amt, date, int } from '../../parts/format.js';
import entityStyles from '../../parts/entityHeader.module.css';
import { usePreference } from '../../shell/preferences.js';
import { useBoundedUrlPage } from '../../shell/urlState.js';
import listStyles from '../../lists/listTab.module.css';
import {
    PendingPayload,
    PendingSummary,
    pendingActionDetails,
} from '../mempool/pendingDetails.jsx';
import { pendingTxHeaderRows } from './txHeaderRows.js';
import { loadTransactionPayload } from './loadTransaction.js';
import styles from './tx.module.css';

function AddressLink({ coin, value }) {
    if (!value) return null;
    const href = addressPage(value, coin);
    if (!href) return <AddressText address={String(value)} />;
    return (
        <a className={styles.address} href={href} title={String(value)}>
            <AddressText address={String(value)} />
        </a>
    );
}

export function waitReason(indexer) {
    if (!indexer?.wait_clears_at) {
        return 'Usually done within about 6 minutes';
    }
    const remaining = new Date(indexer.wait_clears_at).getTime() - Date.now();
    const minutes = Math.max(1, Math.ceil(remaining / 60_000));
    return `Clears in about ${minutes} min`;
}

export function PendingStatus({ coin, state, linkBlock = true }) {
    if (state.state === 'unconfirmed') return <>Unconfirmed, waiting to be mined</>;
    if (state.state === 'indexed') return <>Indexed, loading transaction details</>;
    if (state.state === 'dropped') return <>Dropped or replaced</>;
    if (state.state === 'unavailable') {
        return <>This explorer cannot tell right now. We will keep looking.</>;
    }
    if (state.state === 'unknown') {
        return <>
            This explorer does not see this transaction on the network right now. It may have been
            {' '}dropped or may not have arrived. We will keep looking.
        </>;
    }
    const blockNumber = int(state.block_index);
    return (
        <>
            Confirmed in block{' '}
            {linkBlock
                ? (
                    <a href={`/${coin}/block/${encodeURIComponent(state.block_index)}`}>
                        {blockNumber}
                    </a>
                )
                : blockNumber}
            {state.state === 'confirmed' ? (
                <>. This transaction holds no XChain action itself. It may be an ordinary payment,
                    {' '}or it may prepare a larger action. For those actions, the wallet sends two
                    {' '}transactions and the next one carries the action.</>
            ) : ', XChain indexing'}
        </>
    );
}

function rowValue(row, coin, now, payload) {
    if (row.kind === 'pendingStatus') return <PendingStatus coin={coin} state={row.value} />;
    if (row.kind === 'indexing') return waitReason(row.value);
    if (row.kind === 'address') return <AddressLink coin={coin} value={row.value} />;
    if (row.kind === 'block') return (
        <a href={`/${coin}/block/${encodeURIComponent(row.value)}`}>{int(row.value)}</a>
    );
    if (row.kind === 'confirmations') return `${int(row.value)} confirmation${Number(row.value) === 1 ? '' : 's'}`;
    if (row.kind === 'actionDetails') return <PendingSummary coin={coin} segments={row.value} />;
    if (row.kind === 'payload') return <PendingPayload value={row.value} {...payload} />;
    if (row.kind === 'time') {
        return <>{date(row.value)} <span className={styles.muted}>({ago(row.value, now)})</span></>;
    }
    return String(row.value ?? '');
}

function renderedRows(rows, coin, now, payload) {
    return rows.map((row) => ({
        label: row.label,
        value: rowValue(row, coin, now, payload),
    }));
}

function legSource(state) {
    const credits = state.pending?.credits ?? [];
    return credits.length > 0
        ? { credits: true, legs: credits }
        : { credits: false, legs: state.pending?.debits ?? [] };
}

function legRows(state, legs, credits, start = 0) {
    if (credits) {
        return legs.map((leg, pageIndex) => ({
            key: `${leg.address}:${leg.tick}:${start + pageIndex}`,
            from: state.source,
            to: leg.address,
            amount: leg.amount,
            tick: leg.tick,
        }));
    }
    return legs.map((leg, pageIndex) => ({
        key: `${leg.address}:${leg.tick}:${start + pageIndex}`,
        from: leg.address,
        to: null,
        amount: leg.amount,
        tick: leg.tick,
    }));
}

function pendingLegView(state, rowsPerPage) {
    const source = legSource(state);
    const kind = source.credits ? 'credits' : 'debits';
    const exactCount = Number(state.pending_counts?.[kind]);
    const hasExactCount = Number.isFinite(exactCount) && exactCount >= 0;
    const total = hasExactCount ? exactCount : source.legs.length;
    const size = listPageSize(rowsPerPage);
    const embeddedComplete = !hasExactCount || source.legs.length >= total;
    return { source, kind, total, size, embeddedComplete };
}

function useLegReset({ embeddedComplete, resetKey, shownPage, source, start, size, setLoaded, setPage }) {
    const previousResetKey = useRef(resetKey);
    useEffect(() => {
        const changed = previousResetKey.current !== resetKey;
        previousResetKey.current = resetKey;
        if (changed) setPage(1);
        setLoaded({
            page: embeddedComplete ? shownPage : null,
            legs: embeddedComplete ? source.legs.slice(start, start + size) : [],
            error: null,
        });
    }, [embeddedComplete, resetKey]);
}

function useLegRead({ client, coin, state, kind, total, size, start, shownPage,
    embeddedComplete, revision, setLoaded }) {
    useEffect(() => {
        if(embeddedComplete || !client || total === 0) return undefined;
        let active = true;
        setLoaded({ page: null, legs: [], error: null });
        const params = { COIN: coin, HASH: state.tx_hash };
        const accept = (result) => {
            const resultLegs = Array.isArray(result?.data)
                ? result.data
                : (result?.pending?.[kind] ?? []).slice(start, start + size);
            if(active) setLoaded({ page: shownPage, legs: resultLegs, error: null });
        };
        client.read('txState', params, {
            query: { view: 'rows', section: kind, limit: size, page: shownPage },
        }).then(accept, (error) => {
            if(error?.status !== 404 && error?.status !== 400) {
                if(active) setLoaded({ page: shownPage, legs: [], error });
                return;
            }
            client.read('txState', params).then(accept, fallbackError => {
                if(active) setLoaded({ page: shownPage, legs: [], error: fallbackError });
            });
        });
        return () => { active = false; };
    }, [client, coin, embeddedComplete, kind, revision, shownPage, size, start, state.tx_hash, total]);
}

function pendingLegColumns(coin) {
    return [
        { label: 'From', key: 'from', render: (row) => <AddressLink coin={coin} value={row.from} /> },
        { label: 'To', key: 'to', render: (row) => <AddressLink coin={coin} value={row.to} /> },
        { label: 'Amount', key: 'amount', wrap: true, render: (row) => <AmountOf amount={amt(row.amount)} tickKey="tick" record={row} coin={coin} /> },
        { label: 'Status', key: 'status', width: '7rem', render: () => <Tag>Pending</Tag> },
    ];
}

function PendingLegs({ client, coin, state }) {
    const view = pendingLegView(state, usePreference('rows'));
    const { source, kind, total, size, embeddedComplete } = view;
    const [page, setPage] = useBoundedUrlPage(total, size);
    const pager = pagerState(total, page, size);
    const shownPage = Math.min(page, Math.max(pager.pages, 1));
    const start = (shownPage - 1) * size;
    const [loaded, setLoaded] = useState(() => ({
        page: embeddedComplete ? shownPage : null,
        legs: embeddedComplete ? source.legs.slice(start, start + size) : [],
        error: null,
    }));
    const [revision, setRevision] = useState(0);
    const resetKey = `${state.tx_hash}:${kind}:${size}`;
    const current = loaded.page === shownPage;
    const visibleLegs = current ? loaded.legs : [];
    const rows = legRows(state, visibleLegs, source.credits, start);
    useLegReset({ embeddedComplete, resetKey, shownPage, source, start, size, setLoaded, setPage });
    useLegRead({ client, coin, state, kind, total, size, start, shownPage,
        embeddedComplete, revision, setLoaded });
    const selectPage = (nextPage) => {
        setPage(nextPage);
        if(embeddedComplete) {
            const nextStart = (nextPage - 1) * size;
            setLoaded({
                page: nextPage,
                legs: source.legs.slice(nextStart, nextStart + size),
                error: null,
            });
        }
    };
    const error = current ? loaded.error : null;
    const loading = !embeddedComplete && !current;
    if (total === 0) return null;
    const columns = pendingLegColumns(coin);
    return (
        <Panel className={listStyles.listPanel}>
            <PagingBar state={pager} total={total} onPage={selectPage} />
            {loading ? <p role="status">Loading {kind}...</p> : null}
            {error ? (
                <p role="alert">
                    Could not load {kind}.{' '}
                    <button type="button" onClick={() => {
                        setLoaded({ page: null, legs: [], error: null });
                        setRevision(value => value + 1);
                    }}>Try again</button>
                </p>
            ) : null}
            <div className={listStyles.tableWrapper}>
                <DataTable className={styles.pendingLegsTable} columns={columns} rows={rows} rowKey="key" />
            </div>
            <PagingBar state={pager} total={total} onPage={selectPage} />
        </Panel>
    );
}

export function PendingTransaction({ client, coin, now, state }) {
    const headerRows = pendingTxHeaderRows(state);
    const rows = {
        ...headerRows,
        right: [...summaryRows(pendingActionDetails(state, coin)), ...headerRows.right],
    };
    const payload = {
        length: state.data_length,
        load: client ? () => loadTransactionPayload(client, coin, state.tx_hash) : null,
    };
    return (
        <>
            <Card className={entityStyles.card}>
                <div className={entityStyles.shell}>
                    <div className={`${entityStyles.art} ${styles.art}`} role="img" aria-label="Transaction">
                        <ActionIcon action={state} aria-hidden="true" />
                    </div>
                    <div className={entityStyles.main}>
                        <HeaderLine
                            title="Transaction"
                            sub={<span className={styles.hash}>{state.tx_hash}</span>}
                            className={`${entityStyles.identity} ${styles.txIdentity}`}
                        />
                        <div className={entityStyles.sheet}>
                            <SheetRows rows={[
                                { label: 'Blockchain', value: chainField(coin) },
                                ...renderedRows(rows.left, coin, now, payload),
                            ]} />
                            <SheetRows rows={renderedRows(rows.right, coin, now, payload)} />
                        </div>
                    </div>
                </div>
            </Card>
            <PendingLegs client={client} coin={coin} state={state} />
        </>
    );
}
