// Copyright © 2025–2026 Dankest, LLC
// Based on XChain Platform by Dankest, LLC – https://dankest.llc
//
// SPDX-License-Identifier: AGPL-3.0-or-later
//
// This file is part of XChain Platform. Licensed under the GNU Affero
// General Public License v3.0 or later; see LICENSE.md. A commercial
// license (without AGPL source-disclosure terms) is available -
// contact legal@dankest.llc.

import { useEffect, useState } from 'react';
import {
    ArrowDownToLine,
    ArrowUpFromLine,
    CircleDot,
    CirclePlus,
    Code2,
    Flame,
    Hammer,
    List,
    LockKeyhole,
    Play,
    ReceiptText,
    Send,
    ShieldCheck,
    Store,
} from 'lucide-react';
import { AddressText } from '@xchain-wallet/core/ui/AddressText.jsx';
import { EmptyState } from '@xchain-wallet/core/ui/EmptyState.jsx';
import { StatusMessage } from '@xchain-wallet/core/ui/StatusMessage.jsx';
import { apiClient } from '../../api/client.js';
import { addressHref } from '../../lists/addressHref.js';
import { tokenCell } from '../../lists/cells.jsx';
import cellStyles from '../../lists/cells.module.css';
import { Card } from '../../parts/Card.jsx';
import { DataTable } from '../../parts/DataTable.jsx';
import { HeaderLine } from '../../parts/HeaderLine.jsx';
import { Panel } from '../../parts/Panel.jsx';
import { SheetRows } from '../../parts/SheetRows.jsx';
import { TabBar } from '../../parts/TabBar.jsx';
import { useUrlTab } from '../../shell/urlState.js';
import { Tag } from '../../parts/Tag.jsx';
import { ago, amt, date, int } from '../../parts/format.js';
import entityStyles from '../../parts/entityHeader.module.css';
import { PageState } from '../../shell/PageState.jsx';
import {
    actionHeader,
    actionTitle,
    balanceRows,
    detailRows,
    feeRows,
} from './actionSheet.js';
import { loadAction, loadActionProof } from './loadAction.js';
import styles from './action.module.css';

const ACTION_ICONS = Object.freeze({
    CONTRACT: Code2,
    DESTROY: Flame,
    DISPENSER: Store,
    EXECUTE: Play,
    ISSUE: CirclePlus,
    MINT: Hammer,
    SEND: Send,
});

const TABS = Object.freeze([
    { key: 'details', label: 'Details', icon: List },
    { key: 'credits', label: 'Credits', icon: ArrowDownToLine },
    { key: 'debits', label: 'Debits', icon: ArrowUpFromLine },
    { key: 'escrows', label: 'Escrows', icon: LockKeyhole },
    { key: 'fees', label: 'Fees', icon: ReceiptText },
    { key: 'proof', label: 'Proof', icon: ShieldCheck },
]);

function fieldLabel(key) {
    const words = String(key).replaceAll('_', ' ');
    return words.charAt(0).toUpperCase() + words.slice(1);
}

function AddressLink({ coin, value }) {
    return (
        <a
            className={styles.address}
            href={addressHref(String(value), coin)}
            title={String(value)}
            style={{ display: 'block', minWidth: 0 }}
        >
            <AddressText address={String(value)} className={cellStyles.linkedAddress} />
        </a>
    );
}

function RowValue({ coin, now, row }) {
    if (row.kind === 'status') {
        const valid = String(row.value).toLowerCase() === 'valid';
        return <Tag ok={valid}>{valid ? 'Valid' : String(row.value)}</Tag>;
    }
    if (row.kind === 'time') {
        return <>{date(row.value)} <span className={styles.muted}>({ago(row.value, now)})</span></>;
    }
    if (row.kind === 'hash') {
        return (
            <a
                className={styles.mono}
                href={`/${coin}/tx/${encodeURIComponent(row.value)}`}
                title={String(row.value)}
                style={{ display: 'block', minWidth: 0 }}
            >
                <AddressText address={String(row.value)} />
            </a>
        );
    }
    if (row.kind === 'address') return <AddressLink coin={coin} value={row.value} />;
    if (row.kind === 'fee') return <>{amt(row.value.amount)} {row.value.tick}</>;
    if (row.kind === 'int') {
        if (row.label === 'Block') {
            return <a href={`/${coin}/block/${encodeURIComponent(row.value)}`}>{int(row.value)}</a>;
        }
        return int(row.value);
    }
    if (row.kind === 'mono') return <span className={styles.mono}>{String(row.value)}</span>;
    if (row.kind === 'amount') return amt(row.value);
    return String(row.value ?? '');
}

function renderedRows(rows, coin, now) {
    return rows.map((row) => ({
        label: row.label,
        value: <RowValue coin={coin} now={now} row={row} />,
    }));
}

function ActionHeader({ action, coin, now }) {
    const Icon = ACTION_ICONS[String(action.action).toUpperCase()] ?? CircleDot;
    const sheet = actionHeader(action);
    return (
        <Card className={entityStyles.card}>
            <div className={entityStyles.shell}>
                <div className={`${entityStyles.art} ${styles.art}`} role="img" aria-label={`${action.action} action`}>
                    <Icon aria-hidden="true" />
                </div>
                <div className={entityStyles.main}>
                    <HeaderLine
                        title={actionTitle(action)}
                        sub="Action"
                        className={entityStyles.identity}
                    />
                    <div className={entityStyles.sheet}>
                        <SheetRows rows={renderedRows(sheet.left, coin, now)} />
                        <SheetRows rows={renderedRows(sheet.right, coin, now)} />
                    </div>
                </div>
            </div>
        </Card>
    );
}

function EmptyPanel({ title }) {
    return <EmptyState title={title} />;
}

function BalancePanel({ coin, kind, rows }) {
    const title = fieldLabel(kind);
    const columns = [
        {
            label: 'Address',
            key: 'address',
            render: (row) => <AddressLink coin={coin} value={row.address} />,
        },
        tokenCell('Token', 'tick'),
        { label: 'Amount', key: 'amount', numeric: true, render: (row) => amt(row.amount) },
    ];
    return (
        <Panel id="action-panel" labelledBy="action-tabs" headLeft={title} headRight={int(rows.length)}>
            {rows.length ? (
                <DataTable
                    className={styles.balanceTable}
                    columns={columns}
                    context={{ coin }}
                    rows={rows}
                    rowKey={(row, index) => `${row.address}:${row.tick}:${index}`}
                />
            ) : <EmptyPanel title={`No ${kind}`} />}
        </Panel>
    );
}

function SendsTable({ coin, sends }) {
    if (!sends.length) return null;
    const columns = [
        {
            label: 'Source', key: 'source', render: (row) => (
                row.source ? <AddressLink coin={coin} value={row.source} /> : null
            ),
        },
        {
            label: 'Destination', key: 'destination', render: (row) => (
                row.destination ? <AddressLink coin={coin} value={row.destination} /> : null
            ),
        },
        tokenCell('Token', 'tick'),
        { label: 'Amount', key: 'amount', numeric: true, render: (row) => amt(row.amount) },
    ];
    return (
        <div className={styles.sends}>
            <h2>Sends</h2>
            <DataTable columns={columns} context={{ coin }} rows={sends} />
        </div>
    );
}

function DetailsPanel({ action, coin, now }) {
    const rows = detailRows(action);
    const sends = Array.isArray(action.sends)
        ? action.sends.map((send) => ({
            ...send,
            source: send.source ?? action.source,
        }))
        : [];
    return (
        <Panel id="action-panel" labelledBy="action-tabs" headLeft="Details">
            {rows.length ? <SheetRows rows={renderedRows(rows, coin, now)} /> : null}
            <SendsTable coin={coin} sends={sends} />
        </Panel>
    );
}

function FeesPanel({ action, coin, now }) {
    const rows = feeRows(action.fee);
    return (
        <Panel id="action-panel" labelledBy="action-tabs" headLeft="Fees" headRight={int(rows.length)}>
            {rows.length
                ? <SheetRows rows={renderedRows(rows, coin, now)} />
                : <EmptyPanel title="No fee" />}
        </Panel>
    );
}

function proofRows(proof) {
    if (proof === null || typeof proof !== 'object' || Array.isArray(proof)) {
        return [{ label: 'Proof', value: String(proof ?? '') }];
    }
    return Object.entries(proof).map(([key, value]) => ({
        label: fieldLabel(key),
        value: typeof value === 'object' && value !== null ? JSON.stringify(value) : String(value ?? ''),
    }));
}

function ProofPanel({ client, coin, index }) {
    const [state, setState] = useState({ loading: false, data: null, error: null });
    const request = () => {
        setState({ loading: true, data: null, error: null });
        loadActionProof(client, coin, index).then(
            (data) => setState({ loading: false, data, error: null }),
            (error) => setState({ loading: false, data: null, error }),
        );
    };
    return (
        <Panel id="action-panel" labelledBy="action-tabs" headLeft="Proof">
            <p className={styles.proofText}>
                Cryptographic proof of this action against a signed checkpoint.
            </p>
            {state.error ? (
                <StatusMessage variant="error" title="Could not load proof">
                    {state.error.message || 'The proof request failed.'}
                </StatusMessage>
            ) : null}
            {state.data ? <SheetRows rows={proofRows(state.data)} /> : null}
            {!state.data ? (
                <button className={styles.proofButton} type="button" onClick={request} disabled={state.loading}>
                    {state.loading ? 'Requesting proof…' : 'Request proof'}
                </button>
            ) : null}
        </Panel>
    );
}

function ActionTabs({ action, client, coin, index, now }) {
    const [selected, setSelected] = useUrlTab('details', TABS.map(({ key }) => key));
    const lists = {
        credits: balanceRows(action.credits),
        debits: balanceRows(action.debits),
        escrows: balanceRows(action.escrows),
    };
    const counts = {
        credits: lists.credits.length,
        debits: lists.debits.length,
        escrows: lists.escrows.length,
        fees: feeRows(action.fee).length,
    };
    let panel;
    if (selected === 'details') panel = <DetailsPanel action={action} coin={coin} now={now} />;
    else if (selected === 'fees') panel = <FeesPanel action={action} coin={coin} now={now} />;
    else if (selected === 'proof') {
        panel = <ProofPanel client={client} coin={coin} index={index} />;
    } else {
        panel = <BalancePanel coin={coin} kind={selected} rows={lists[selected]} />;
    }
    return (
        <div className={styles.tabs}>
            <TabBar
                id="action-tabs"
                panelId="action-panel"
                items={TABS}
                value={selected}
                onChange={setSelected}
                counts={counts}
            />
            {panel}
        </div>
    );
}

function ActionContent({ data, client, coin, index, now }) {
    return (
        <>
            <ActionHeader action={data.action} coin={coin} now={now} />
            <ActionTabs action={data.action} client={client} coin={coin} index={index} now={now} />
        </>
    );
}

export function ActionPage({
    client = apiClient,
    coin,
    data = null,
    id = null,
    index = id,
    now = Math.floor(Date.now() / 1000),
}) {
    const [revision, setRevision] = useState(0);
    const [state, setState] = useState(() => ({ data, error: null, loading: data === null }));

    useEffect(() => {
        if (data !== null) {
            setState({ data, error: null, loading: false });
            return undefined;
        }
        let active = true;
        setState({ data: null, error: null, loading: true });
        loadAction(client, coin, index).then(
            (result) => { if (active) setState({ data: result, error: null, loading: false }); },
            (error) => { if (active) setState({ data: null, error, loading: false }); },
        );
        return () => { active = false; };
    }, [client, coin, data, index, revision]);

    return (
        <main className={styles.page}>
            <PageState
                loading={state.loading}
                notFound={state.data?.miss === true}
                error={state.error}
                onRetry={() => setRevision((value) => value + 1)}
            >
                {state.data && !state.data.miss ? (
                    <ActionContent
                        data={state.data}
                        client={client}
                        coin={coin}
                        index={index}
                        now={now}
                    />
                ) : null}
            </PageState>
        </main>
    );
}
