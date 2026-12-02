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
import { ChevronRight } from 'lucide-react';
import { AddressText } from '@xchain-wallet/core/ui/AddressText.jsx';
import { apiClient } from '../../api/client.js';
import { Amount } from '../../money/Amount.jsx';
import { Card } from '../../parts/Card.jsx';
import { ChainChip } from '../../parts/ChainChip.jsx';
import { DataTable } from '../../parts/DataTable.jsx';
import { HeaderLine } from '../../parts/HeaderLine.jsx';
import { SheetRows } from '../../parts/SheetRows.jsx';
import { Tag } from '../../parts/Tag.jsx';
import { ago, amt, date, int, short } from '../../parts/format.js';
import partStyles from '../../parts/parts.module.css';
import { PageState } from '../../shell/PageState.jsx';
import { chainDescriptor } from '../../shell/SearchResults.jsx';
import addressStyles from '../address/address.module.css';
import { loadTransaction } from './loadTransaction.js';
import { sentenceParts } from './sentence.js';
import { actionRows, overviewRows, technicalRows } from './txCards.js';
import styles from './tx.module.css';

function label(value) {
    const text = String(value ?? '');
    return text ? text.charAt(0).toUpperCase() + text.slice(1) : '';
}

function StatusTag({ value }) {
    return <Tag ok={String(value).toLowerCase() === 'valid'}>{label(value)}</Tag>;
}

function AddressLink({ coin, value }) {
    if (!value) return null;
    return (
        <a className={styles.address} href={`/${coin}/address/${encodeURIComponent(value)}`}>
            <AddressText address={String(value)} fit={false} />
        </a>
    );
}

function emittedSends(tx, primary) {
    const indexes = new Set((primary?.emissions ?? []).map((item) => String(item.action_index)));
    return (tx?.actions ?? [])
        .filter((item) => indexes.has(String(item.action_index)) && item.action === 'SEND')
        .map((item) => item.details)
        .filter(Boolean);
}

function sentenceSubject(tx, primary) {
    return {
        ...primary,
        source: primary?.source ?? tx?.source,
        method: primary?.method ?? primary?.method_name,
        contractName: primary?.contractName ?? primary?.contract_meta_name,
        contractVersion: primary?.contractVersion ?? primary?.contract_meta_version,
        sends: primary?.sends ?? emittedSends(tx, primary),
    };
}

function SummarySentence({ coin, tx, primary }) {
    const parts = sentenceParts(sentenceSubject(tx, primary));
    return (
        <p className={styles.summary}>
            {parts.map((part, index) => {
                if (part.kind === 'address') {
                    return <AddressLink coin={coin} value={part.value} key={index} />;
                }
                if (part.kind === 'strong') return <strong key={index}>{part.value}</strong>;
                if (part.kind === 'amount') {
                    return <strong key={index}>{amt(part.amount)} {part.tick}</strong>;
                }
                return <span key={index}>{part.value}</span>;
            })}
        </p>
    );
}

function RowValue({ coin, network, now, row }) {
    if (row.kind === 'hash') {
        return <a className={styles.mono} href={`/${coin}/tx/${row.value}`}>{short(row.value, 10, 8)}</a>;
    }
    if (row.kind === 'status') return <StatusTag value={row.value} />;
    if (row.kind === 'time') {
        return <>{date(row.value)} <span className={styles.muted}>({ago(row.value, now)})</span></>;
    }
    if (row.kind === 'address') return <AddressLink coin={coin} value={row.value} />;
    if (row.kind === 'fee') return <>{amt(row.value.amount)} {row.value.tick}</>;
    if (row.kind === 'gas') return <>{int(row.value.used)} of {int(row.value.limit)}</>;
    if (row.kind === 'int') return int(row.value);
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
    return String(row.value ?? '');
}

function DetailCards({ coin, network, now, primary, tx }) {
    const context = { coin, network, now };
    const toRows = (rows) => rows.map((row) => ({
        label: row.label,
        value: <RowValue {...context} row={row} />,
    }));
    return (
        <div className={styles.detailGrid}>
            <Card title="Overview">
                <SheetRows rows={toRows(overviewRows(tx, primary))} />
            </Card>
            <Card title="Technical data" className={styles.technical}>
                <SheetRows rows={toRows(technicalRows(tx, primary))} />
            </Card>
        </div>
    );
}

function actionDetail(row, primary) {
    const detail = row.details ?? {};
    let text = '';
    if (row.action === 'EXECUTE') {
        const source = String(row.index) === String(primary?.action_index) ? primary : detail;
        const contract = [source?.contract_meta_name, source?.contract_meta_version]
            .filter(Boolean).join(' ');
        text = [source?.method_name, contract && `on ${contract}`].filter(Boolean).join(' ');
    } else if (row.action === 'SEND') {
        text = `${amt(detail.amount)} ${detail.tick ?? ''} to ${detail.destination ?? ''}`.trim();
    } else if (row.action === 'MINT') {
        text = `${amt(detail.amount)} ${detail.tick ?? ''}`.trim();
    } else if (row.action === 'ISSUE') {
        text = String(detail.tick ?? '');
    } else {
        text = Object.values(detail).filter((value) => value != null).join(' ');
    }
    return row.emittedBy === null
        ? text
        : `${text}${text ? '. ' : ''}Emitted by EXECUTE #${row.emittedBy}.`;
}

function actionHref(coin, index) {
    return `/${coin}/action/${encodeURIComponent(index)}`;
}

function ActionsCard({ coin, primary, tx }) {
    const rows = actionRows(tx, primary);
    const columns = [
        {
            label: 'Index', key: 'index', numeric: true, render: (row) => (
                <a href={actionHref(coin, row.index)}>{int(row.index)}</a>
            ),
        },
        { label: 'Action', key: 'action', render: (row) => <Tag>{row.action}</Tag> },
        { label: 'Detail', key: 'detail', render: (row) => actionDetail(row, primary) },
        { label: 'Status', key: 'status', render: (row) => <StatusTag value={row.status} /> },
        {
            label: 'View', key: 'view', align: 'right', render: (row) => (
                <a className={partStyles.headerAction} href={actionHref(coin, row.index)}>
                    View
                    <ChevronRight aria-hidden="true" size={16} />
                </a>
            ),
        },
    ];
    return (
        <Card title="Actions">
            <DataTable
                className={styles.actionsTable}
                columns={columns}
                rows={rows}
                rowKey="index"
            />
        </Card>
    );
}

function TransactionContent({ coin, data, now }) {
    const { confirmations, network, primary, tx } = data;
    const tags = [
        <ChainChip descriptor={chainDescriptor(coin)} key="chain" />,
        <StatusTag value={primary.status} key="status" />,
        <Tag key="confirmations">{int(confirmations)} confirmations</Tag>,
    ];
    return (
        <>
            <Card className={styles.headerCard}>
                <HeaderLine
                    title="Transaction"
                    tags={tags}
                    sub={<span className={styles.hash}>{tx.tx_hash}</span>}
                />
                <SummarySentence coin={coin} tx={tx} primary={primary} />
            </Card>
            <DetailCards coin={coin} network={network} now={now} primary={primary} tx={tx} />
            <ActionsCard coin={coin} primary={primary} tx={tx} />
        </>
    );
}

export function TransactionPage({
    client = apiClient,
    coin,
    data = null,
    hash = null,
    id = null,
    now = Math.floor(Date.now() / 1000),
}) {
    const transactionHash = hash ?? id;
    const [state, setState] = useState(() => ({ data, error: null, loading: data === null }));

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
                error={state.error}
            >
                {state.data && !state.data.miss
                    ? <TransactionContent coin={coin} data={state.data} now={now} />
                    : null}
            </PageState>
        </main>
    );
}
