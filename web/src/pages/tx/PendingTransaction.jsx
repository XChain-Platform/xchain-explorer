// Copyright © 2025-2026 Dankest, LLC
// Based on XChain Platform by Dankest, LLC - https://dankest.llc
//
// SPDX-License-Identifier: AGPL-3.0-or-later
//
// This file is part of XChain Platform. Licensed under the GNU Affero
// General Public License v3.0 or later; see LICENSE.md. A commercial
// license (without AGPL source-disclosure terms) is available -
// contact legal@dankest.llc.

import { AddressText } from '@xchain-wallet/core/ui/AddressText.jsx';
import { ActionIcon } from '../../actions/ActionIcon.jsx';
import { addressHref } from '../../lists/addressHref.js';
import cellStyles from '../../lists/cells.module.css';
import { Card } from '../../parts/Card.jsx';
import { ChainChip } from '../../parts/ChainChip.jsx';
import { DataTable } from '../../parts/DataTable.jsx';
import { HeaderLine } from '../../parts/HeaderLine.jsx';
import { Panel } from '../../parts/Panel.jsx';
import { SheetRows } from '../../parts/SheetRows.jsx';
import { Tag } from '../../parts/Tag.jsx';
import { ago, amt, date } from '../../parts/format.js';
import entityStyles from '../../parts/entityHeader.module.css';
import { chainDescriptor } from '../../shell/SearchResults.jsx';
import listStyles from '../../lists/listTab.module.css';
import { pendingTxHeaderRows } from './txHeaderRows.js';
import styles from './tx.module.css';

function AddressLink({ coin, value }) {
    if (!value) return null;
    return (
        <a className={styles.address} href={addressHref(String(value), coin)} title={String(value)}>
            <AddressText address={String(value)} className={cellStyles.linkedAddress} />
        </a>
    );
}

function waitReason(indexer) {
    if (!indexer?.wait_clears_at) {
        return 'Usually done within about 6 minutes';
    }
    const remaining = new Date(indexer.wait_clears_at).getTime() - Date.now();
    const minutes = Math.max(1, Math.ceil(remaining / 60_000));
    return `Clears in about ${minutes} min`;
}

function PendingStatus({ coin, state }) {
    if (state.state === 'unconfirmed') return <>Unconfirmed, waiting to be mined</>;
    if (state.state === 'indexed') return <>Indexed, loading transaction details</>;
    return (
        <>
            Confirmed in block{' '}
            <a href={`/${coin}/block/${encodeURIComponent(state.block_index)}`}>
                {state.block_index}
            </a>
            {', XChain indexing'}
        </>
    );
}

function rowValue(row, coin, now) {
    if (row.kind === 'pendingStatus') return <PendingStatus coin={coin} state={row.value} />;
    if (row.kind === 'indexing') return waitReason(row.value);
    if (row.kind === 'address') return <AddressLink coin={coin} value={row.value} />;
    if (row.kind === 'time') {
        return <>{date(row.value)} <span className={styles.muted}>({ago(row.value, now)})</span></>;
    }
    return String(row.value ?? '');
}

function renderedRows(rows, coin, now) {
    return rows.map((row) => ({
        label: row.label,
        value: rowValue(row, coin, now),
    }));
}

function legRows(state) {
    const credits = state.pending?.credits ?? [];
    if (credits.length > 0) {
        return credits.map((leg, index) => ({
            key: `${leg.address}:${leg.tick}:${index}`,
            from: state.source,
            to: leg.address,
            amount: leg.amount,
            tick: leg.tick,
        }));
    }
    return (state.pending?.debits ?? []).map((leg, index) => ({
        key: `${leg.address}:${leg.tick}:${index}`,
        from: leg.address,
        to: null,
        amount: leg.amount,
        tick: leg.tick,
    }));
}

function PendingLegs({ coin, state }) {
    const rows = legRows(state);
    if (rows.length === 0) return null;
    const columns = [
        { label: 'From', key: 'from', render: (row) => <AddressLink coin={coin} value={row.from} /> },
        { label: 'To', key: 'to', render: (row) => <AddressLink coin={coin} value={row.to} /> },
        { label: 'Amount', key: 'amount', render: (row) => `${amt(row.amount)} ${row.tick}` },
        { label: 'Status', key: 'status', width: '7rem', render: () => <Tag>Pending</Tag> },
    ];
    return (
        <Panel className={listStyles.listPanel}>
            <DataTable columns={columns} rows={rows} rowKey="key" />
        </Panel>
    );
}

export function PendingTransaction({ coin, now, state }) {
    const rows = pendingTxHeaderRows(state);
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
                            tags={[
                                <ChainChip descriptor={chainDescriptor(coin)} key="chain" />,
                                <Tag key="status">Pending</Tag>,
                            ]}
                            sub={<span className={styles.hash}>{state.tx_hash}</span>}
                            className={`${entityStyles.identity} ${styles.txIdentity}`}
                        />
                        <div className={entityStyles.sheet}>
                            <SheetRows rows={renderedRows(rows.left, coin, now)} />
                            <SheetRows rows={renderedRows(rows.right, coin, now)} />
                        </div>
                    </div>
                </div>
            </Card>
            <PendingLegs coin={coin} state={state} />
        </>
    );
}
