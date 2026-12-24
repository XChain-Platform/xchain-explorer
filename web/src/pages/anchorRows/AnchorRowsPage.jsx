// Copyright © 2025-2026 Dankest, LLC
// Based on XChain Platform by Dankest, LLC - https://dankest.llc
//
// SPDX-License-Identifier: AGPL-3.0-or-later
//
// This file is part of XChain Platform. Licensed under the GNU Affero
// General Public License v3.0 or later; see LICENSE.md. A commercial
// license (without AGPL source-disclosure terms) is available -
// contact legal@dankest.llc.

import { useEffect, useState } from 'react';
import { Button } from '@xchain-wallet/core/ui/Button.jsx';
import { StatusMessage } from '@xchain-wallet/core/ui/StatusMessage.jsx';

import { apiClient } from '../../api/client.js';
import { textCell } from '../../lists/cells.jsx';
import { Card } from '../../parts/Card.jsx';
import { DataTable } from '../../parts/DataTable.jsx';
import { HeaderLine } from '../../parts/HeaderLine.jsx';
import { SheetRows } from '../../parts/SheetRows.jsx';
import { PageState } from '../../shell/PageState.jsx';
import styles from './anchorRows.module.css';

function fullHash(value) {
    return <code className={styles.hash}>{String(value ?? '')}</code>;
}

function anchorValue(batch, coin) {
    if (batch.anchor_txid === null || batch.anchor_txid === undefined) return '-';
    return (
        <a href={`/${encodeURIComponent(coin)}/anchor/${encodeURIComponent(batch.anchor_txid)}`}>
            {fullHash(batch.anchor_txid)}
        </a>
    );
}

function summaryRows(batch, coin) {
    return [
        { label: 'Network', value: String(batch.network ?? '') },
        { label: 'Row Root', value: fullHash(batch.row_root) },
        { label: 'Row Count', value: String(batch.row_count ?? '') },
        { label: 'Match Count', value: String(batch.match_count ?? '') },
        { label: 'Batch Seq', value: String(batch.batch_seq ?? '') },
        { label: 'Anchor', value: anchorValue(batch, coin) },
    ];
}

function proofHref(row, batch, coin) {
    const parts = [
        coin, 'api', 'proof', 'anchor-row', batch.network, batch.row_root, row.leaf_index,
    ];
    return `/${parts.map((part) => encodeURIComponent(part)).join('/')}`;
}

const COLUMNS = Object.freeze([
    Object.freeze({ ...textCell('Leaf', 'leaf_index'), width: '6rem' }),
    Object.freeze({ ...textCell('Kind', 'kind'), width: '10rem' }),
    Object.freeze({
        label: 'Exact Row JSON',
        key: 'row_json',
        wrap: true,
        render: (row) => <code className={styles.rowJson}>{row.row_json}</code>,
    }),
    Object.freeze({
        label: '',
        key: 'proof',
        width: '6rem',
        render: (row, index, context) => (
            <a href={proofHref(row, context.batch, context.coin)}>Proof</a>
        ),
    }),
]);

function useAnchorRows(client, params) {
    const [state, setState] = useState({
        batch: null, rows: [], loading: true, error: null,
    });
    const [loadingMore, setLoadingMore] = useState(false);

    useEffect(() => {
        let active = true;
        setState({ batch: null, rows: [], loading: true, error: null });
        client.read('anchor_rows', params).then(
            (payload) => active && setState({
                batch: payload?.batch ?? {},
                rows: Array.isArray(payload?.rows) ? payload.rows : [],
                loading: false,
                error: null,
            }),
            (error) => active && setState({
                batch: null, rows: [], loading: false, error,
            }),
        );
        return () => { active = false; };
    }, [client, params.COIN, params.NETWORK, params.ROW_ROOT]);

    const loadMore = () => {
        const after = Number(state.rows.at(-1)?.leaf_index);
        setLoadingMore(true);
        client.read('anchor_rows', params, { query: { after } }).then(
            (payload) => setState((current) => ({
                ...current,
                batch: payload?.batch ?? current.batch,
                rows: [...current.rows, ...(Array.isArray(payload?.rows) ? payload.rows : [])],
            })),
            (error) => setState((current) => ({ ...current, error })),
        ).finally(() => setLoadingMore(false));
    };
    return { ...state, loadingMore, loadMore };
}

function RowsCard({ batch, coin, rows, loadingMore, onMore }) {
    const lastIndex = Number(rows.at(-1)?.leaf_index);
    const hasMore = rows.length > 0 && lastIndex + 1 < Number(batch.row_count);
    return (
        <Card title="Proven Rows" className={styles.card}>
            <DataTable
                columns={COLUMNS}
                rows={rows}
                rowKey="leaf_index"
                context={{ batch, coin }}
            />
            {hasMore ? (
                <Button
                    variant="secondary"
                    size="sm"
                    disabled={loadingMore}
                    onClick={onMore}
                >
                    Load more
                </Button>
            ) : null}
        </Card>
    );
}

function errorText(error) {
    return error?.body?.error
        ? String(error.body.error)
        : 'Could not load anchored rows';
}

function AnchorRowsError({ error }) {
    return (
        <>
            <HeaderLine title="Anchored Archive Rows" />
            <StatusMessage variant="error">{errorText(error)}</StatusMessage>
        </>
    );
}

export function AnchorRowsPage({
    anchorNetwork,
    client = apiClient,
    coin,
    rowRoot,
}) {
    const params = { COIN: coin, NETWORK: anchorNetwork, ROW_ROOT: rowRoot };
    const state = useAnchorRows(client, params);
    return (
        <main className={styles.main}>
            <PageState loading={state.loading}>
                {state.error ? <AnchorRowsError error={state.error} /> : null}
                {!state.error && state.batch ? (
                    <>
                        <HeaderLine title="Anchored Archive Rows" />
                        <Card className={styles.card}>
                            <SheetRows rows={summaryRows(state.batch, coin)} />
                        </Card>
                        <RowsCard
                            batch={state.batch}
                            coin={coin}
                            rows={state.rows}
                            loadingMore={state.loadingMore}
                            onMore={state.loadMore}
                        />
                    </>
                ) : null}
            </PageState>
        </main>
    );
}
