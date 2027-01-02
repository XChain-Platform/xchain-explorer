// Copyright © 2025–2026 Dankest, LLC
// Based on XChain Platform by Dankest, LLC – https://dankest.llc
//
// SPDX-License-Identifier: AGPL-3.0-or-later
//
// This file is part of XChain Platform. Licensed under the GNU Affero
// General Public License v3.0 or later; see LICENSE.md. A commercial
// license (without AGPL source-disclosure terms) is available -
// contact legal@dankest.llc.

import { useEffect, useMemo, useRef, useState } from 'react';
import {
    ArrowDownToLine,
    ArrowUpFromLine,
    FileText,
    List,
    LockKeyhole,
    ReceiptText,
    ShieldCheck,
    Store,
} from 'lucide-react';
import { AddressText } from '@xchain-wallet/core/ui/AddressText.jsx';
import { EmptyState } from '@xchain-wallet/core/ui/EmptyState.jsx';
import { StatusMessage } from '@xchain-wallet/core/ui/StatusMessage.jsx';
import { apiClient } from '../../api/client.js';
import { ActionIcon } from '../../actions/ActionIcon.jsx';
import { TokenIcon } from '../../actions/TokenIcon.jsx';
import { ActionDetails } from '../../actions/ActionDetails.jsx';
import { actionDetails } from '../../actions/details/index.js';
import { addressPage } from '../../lists/addressHref.js';
import { FieldLink, PageLink } from '../../links/FieldLink.jsx';
import { fieldLink } from '../../links/fieldLinks.js';
import { fileLabel } from './fileContent.js';
import { tokenCell } from '../../lists/cells.jsx';
import { ListTab } from '../../lists/ListTab.jsx';
import { listPageSize } from '../../lists/listPaging.js';
import { startListTabPrefetch } from '../../lists/listPrefetch.js';
import { getPreference, usePreference } from '../../shell/preferences.js';
import { Card } from '../../parts/Card.jsx';
import { chainField } from '../../parts/chainField.jsx';
import { DataTable } from '../../parts/DataTable.jsx';
import { HeaderLine } from '../../parts/HeaderLine.jsx';
import { Panel } from '../../parts/Panel.jsx';
import { SheetRows } from '../../parts/SheetRows.jsx';
import { TabBar } from '../../parts/TabBar.jsx';
import { readUrlParam, urlPage, useUrlTab, writeUrlParams } from '../../shell/urlState.js';
import { pendingActionDetails, PendingPayload, PendingSummary } from '../mempool/pendingDetails.jsx';
import { Tag } from '../../parts/Tag.jsx';
import { ago, amt, date, int } from '../../parts/format.js';
import entityStyles from '../../parts/entityHeader.module.css';
import { PageState } from '../../shell/PageState.jsx';
import { dispenserPath } from '../../dispenser/dispenser.js';
import { LinkButton } from '../../parts/LinkButton.jsx';
import {
    actionHeader,
    actionTitle,
    balanceRows,
    detailRows,
    emittedByText,
    feeRows,
    recipientCount,
    recipientSummary,
} from './actionSheet.js';
import { summaryRows } from '../mempool/decodedAction.js';
import { FileContent } from './FileContent.jsx';
import { loadAction, loadActionPayload, loadActionProof } from './loadAction.js';
import { NestedSections, StructuredValue } from './nestedSections.jsx';
import { proofRefusal } from './proofRefusal.js';
import styles from './action.module.css';

const TABS = Object.freeze([
    { key: 'details', label: 'Details', icon: List },
    { key: 'credits', label: 'Credits', icon: ArrowDownToLine },
    { key: 'debits', label: 'Debits', icon: ArrowUpFromLine },
    { key: 'escrows', label: 'Escrows', icon: LockKeyhole },
    { key: 'fees', label: 'Fees', icon: ReceiptText },
    { key: 'proof', label: 'Proof', icon: ShieldCheck },
]);
// A file upload also shows the file itself, beside its details.
const FILE_TABS = Object.freeze([
    TABS[0], { key: 'file', label: 'File', icon: FileText }, ...TABS.slice(1),
]);
const ROW_ENDPOINTS = Object.freeze({
    credits: 'actionCredits',
    debits: 'actionDebits',
    escrows: 'actionEscrows',
});

function fieldLabel(key) {
    const words = String(key).replaceAll('_', ' ');
    return words.charAt(0).toUpperCase() + words.slice(1);
}

function AddressLink({ coin, value }) {
    const href = addressPage(value, coin);
    if (!href) return <AddressText address={String(value ?? '')} />;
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

// Long values in the Details body stay one line until clicked.
const ONE_LINE = 20;

// Names the execution and its contract as one line with a link for each.
function EmittedBy({ by, coin }) {
    return (
        <span className={styles.oneLine} title={emittedByText(by)}>
            EXECUTE <PageLink kind="action" value={by.execution_index} coin={coin}>{by.execution_index}</PageLink>
            {by.contract_index === null || by.contract_index === undefined ? null : <>
                {' '}on contract <PageLink kind="contract" value={by.contract_index} coin={coin}>{by.contract_index}</PageLink>
            </>}
        </span>
    );
}

const LINK_STYLES = Object.freeze({ address: styles.address, hash: styles.address });

function RowValue({ coin, now, row, payload = null, records = [] }) {
    const link = row.name === undefined ? null : fieldLink(row.name, row.value, {
        coin, records: row.record ? [row.record, ...records] : records, self: records.at(-1)?.action_index, now,
    });
    if (link) return <FieldLink link={link} value={row.value} className={LINK_STYLES[link.kind]} />;
    if (row.kind === 'emittedBy') return <EmittedBy by={row.by} coin={coin} />;
    if (row.kind === 'payload') return <PendingPayload value={row.value} {...payload} />;
    if (row.kind === 'actionDetails') return <PendingSummary coin={coin} segments={row.value} />;
    if (row.kind === 'text' && String(row.value ?? '').length > ONE_LINE) {
        return <PendingPayload value={String(row.value)} />;
    }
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
    if (row.kind === 'fee') return <>{amt(row.value.amount)} <PageLink kind="token" value={row.value.tick} coin={coin}>{row.value.tick}</PageLink></>;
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

function renderedRows(rows, coin, now, payload, records) {
    return rows.map((row) => ({
        label: row.label,
        value: <RowValue coin={coin} now={now} row={row} payload={payload} records={records} />,
    }));
}

// The ticker is the only label shown: a name a token gives itself can imitate another token.
function linkedTokenRows(action, coin) {
    if (action.action !== 'FILE' || Number(action.action_format) === 2 || action.file_part
        || !Array.isArray(action.linked_tokens)) return [];
    const tokens = action.linked_tokens;
    const more = action.linked_tokens_more === true;
    const values = tokens.map(({ tick }) => {
        const label = fileLabel(tick);
        return {
            key: `linked-token:${tick}`,
            value: (
                <a className={styles.linkedToken}
                    href={`/${encodeURIComponent(coin)}/token/${encodeURIComponent(tick)}`}
                    title={label}>
                    <TokenIcon coin={coin} tick={tick} />
                    <span>{label}</span>
                </a>
            ),
        };
    });
    if (!values.length) values.push({ key: 'linked-token-none', value: <span className={styles.muted}>None</span> });
    if (more) {
        values.push({
            key: 'linked-token-more',
            value: <span className={styles.muted}>More than {tokens.length} tokens</span>,
        });
    }
    const heading = tokens.length > 1 || more ? 'Linked Tokens' : 'Linked Token';
    return values.map((row, index) => ({ ...row, label: index === 0 ? heading : '' }));
}

// Offers the dispenser a valid create opened.
function dispenserActions(action, coin) {
    if (action.action !== 'DISPENSER' || action.status !== 'valid') return [];
    return [
        <LinkButton key="dispenser" primary icon={Store} href={dispenserPath(coin, action.action_index)}>
            View dispenser
        </LinkButton>,
    ];
}

function ActionHeader({ action, client, coin, index, now }) {
    const summary = recipientSummary(action);
    const sheet = actionHeader(action, summaryRows(summary && pendingActionDetails(summary, coin)));
    const payload = {
        length: action.tx_data_length,
        load: () => loadActionPayload(client, coin, index),
    };
    const actions = dispenserActions(action, coin);
    return (
        <Card className={entityStyles.card}>
            <div className={entityStyles.shell}>
                <div className={`${entityStyles.art} ${styles.art}`} role="img" aria-label={`${action.action} action`}>
                    <ActionIcon action={action} aria-hidden="true" />
                </div>
                <div className={entityStyles.main}>
                    <HeaderLine
                        title={actionTitle(action)}
                        sub={action.action === 'ANCHOR'
                            ? <ActionDetails coin={coin} segments={actionDetails('ANCHOR', action, coin)} />
                            : 'Action'}
                        actions={actions}
                        className={`${entityStyles.identity} ${actions.length > 0 ? entityStyles.identityWithAction : ''}`.trim()}
                    />
                    <div className={entityStyles.sheet}>
                        <SheetRows rows={[
                            { label: 'Blockchain', value: chainField(coin) },
                            ...renderedRows(sheet.left, coin, now, payload),
                        ]} />
                        <SheetRows rows={[
                            ...renderedRows(sheet.right, coin, now, payload),
                            ...linkedTokenRows(action, coin),
                        ]} />
                    </div>
                </div>
            </div>
        </Card>
    );
}

function EmptyPanel({ title }) {
    return <EmptyState title={title} />;
}

const BALANCE_COLUMNS = Object.freeze([
    {
        label: 'Address',
        key: 'address',
        render: (row, index, { coin } = {}) => <AddressLink coin={coin} value={row.address} />,
    },
    { ...tokenCell('Token', 'tick'), className: styles.tokenCell },
    { label: 'Amount', key: 'amount', numeric: true, render: (row) => amt(row.amount) },
]);

// Describes one ledger tab the way every paged list tab is described.
function balanceTab(kind, index) {
    return {
        key: kind,
        label: fieldLabel(kind),
        endpoint: ROW_ENDPOINTS[kind],
        params: { INDEX: index },
        query: { view: 'rows' },
    };
}

// Answers a tab's page reads from rows already in hand, in the server's shape.
function heldRows(rows) {
    return {
        read: (name, params, { query }) => {
            const start = ((query.page ?? 1) - 1) * query.limit;
            const body = { total: rows.length, data: rows.slice(start, start + query.limit) };
            // Answers on a later task, as a network read does.
            return new Promise((resolve) => { setTimeout(resolve, 0, body); });
        },
    };
}

function BalanceList({ client, coin, index, kind, count, rows, counted, prefetch }) {
    const params = useMemo(() => ({ COIN: coin }), [coin]);
    const size = listPageSize(usePreference('rows'));
    // Draws a list the action read already holds in full, when it fits one page.
    const whole = Array.isArray(rows) && rows.length === count && count <= size;
    const response = useMemo(() => (whole ? { data: rows, total: rows.length } : null), [whole, rows]);
    // A server from before this release sends no counts and has no list route, only the rows.
    const older = !counted && Array.isArray(rows) && rows.length === count && count > 0;
    const held = useMemo(() => (older ? heldRows(rows) : null), [older, rows]);
    return (
        <div className={styles.balanceList}>
            <ListTab
                id="action-panel"
                labelledBy="action-tabs"
                tab={balanceTab(kind, index)}
                subject="action"
                params={params}
                count={count}
                response={response}
                columns={BALANCE_COLUMNS}
                mapRows={balanceRows}
                client={held ?? client}
                prefetch={held ? null : prefetch}
            />
        </div>
    );
}

// Names the single recipient, which the action read already carries.
function recipientRows(action) {
    if(recipientCount(action) !== 1 || action.sends?.length !== 1) return [];
    const [send] = action.sends;
    return [
        { label: 'Destination', kind: 'address', value: send.destination },
        { label: 'Token', kind: 'text', value: send.tick, name: 'tick', record: send },
        { label: 'Amount', kind: 'amount', value: send.amount },
    ].filter(row => row.value !== null && row.value !== undefined && row.value !== ''
        && action[row.label.toLowerCase()] === undefined);
}

function DetailsPanel({ action, client, coin, index, now }) {
    const rows = [...detailRows(action), ...recipientRows(action)];
    return (
        <Panel id="action-panel" labelledBy="action-tabs" headLeft="Details">
            {rows.length ? <SheetRows rows={renderedRows(rows, coin, now, null, [action])} /> : null}
            <NestedSections now={now} action={action} client={client} coin={coin} index={index} />
        </Panel>
    );
}

// Starts a linked tab's first page beside the action read, which it does not need to wait for.
function startLinkedRows(client, coin, index) {
    const kind = readUrlParam('tab');
    if(!Object.hasOwn(ROW_ENDPOINTS, kind ?? '') || !index) return null;
    // Only the first page can be handed to the tab, so a deeper link reads once, later.
    if(urlPage(window, listPageSize(getPreference('rows'))) > 1) return null;
    return startListTabPrefetch(client, balanceTab(kind, index), { COIN: coin },
        (...args) => client.read(...args));
}

// The exact row count the action read carries for a tab, or null when it has none.
function rowCount(action, kind) {
    const count = Number(action.counts?.[kind] ?? action[kind]?.length ?? 0);
    return Number.isFinite(count) && count >= 0 ? count : null;
}

function FeesPanel({ action, coin, now }) {
    const rows = feeRows(action.fee);
    return (
        <Panel id="action-panel" labelledBy="action-tabs" headLeft="Fees" headRight={int(rows.length)}>
            {rows.length
                ? <SheetRows rows={renderedRows(rows, coin, now, null, [action])} />
                : <EmptyPanel title="No fee" />}
        </Panel>
    );
}

function proofRows(proof, context) {
    if (proof === null || typeof proof !== 'object' || Array.isArray(proof)) {
        return [{ label: 'Proof', value: String(proof ?? '') }];
    }
    return Object.entries(proof).map(([key, value]) => ({
        label: fieldLabel(key),
        value: typeof value === 'object' && value !== null
            ? <StructuredValue name={key} value={value} context={context} />
            : <ProofValue name={key} value={value} context={{ ...context, records: [proof, ...context.records] }} />,
    }));
}

function ProofValue({ name, value, context }) {
    const link = fieldLink(name, value, context);
    return link ? <FieldLink link={link} value={value} /> : String(value ?? '');
}

function ProofPanel({ action, client, coin, index, now }) {
    const [state, setState] = useState({ loading: false, data: null, error: null });
    const request = () => {
        setState({ loading: true, data: null, error: null });
        loadActionProof(client, coin, index).then(
            (data) => setState({ loading: false, data, error: null }),
            (error) => setState({ loading: false, data: null, error }),
        );
    };
    const refusal = state.error ? proofRefusal(state.error) : null;
    return (
        <Panel id="action-panel" labelledBy="action-tabs" headLeft="Proof">
            <p className={styles.proofText}>
                Cryptographic proof of this action against a signed checkpoint.
            </p>
            {refusal ? (
                <StatusMessage variant={refusal.variant} title={refusal.title}>
                    {refusal.text}
                </StatusMessage>
            ) : null}
            {state.data ? <SheetRows rows={proofRows(state.data, {
                coin, now, records: [action], self: action.action_index,
            })} /> : null}
            {!state.data && (!refusal || refusal.retry) ? (
                <button className={styles.proofButton} type="button" onClick={request} disabled={state.loading}>
                    {state.loading ? 'Requesting proof…' : 'Request proof'}
                </button>
            ) : null}
        </Panel>
    );
}

// Sends an old link into the recipient list (a paged Details) to Credits.
function moveRecipientLink(action) {
    if(!(Number(action.counts?.sends) > 1)) return;
    const tab = readUrlParam('tab');
    const paged = (tab === null || tab === 'details') && Number(readUrlParam('page')) > 1;
    if(paged || tab === 'sends' || tab === 'recipients') writeUrlParams({ tab: 'credits' });
}

function ActionTabs({ action, client, coin, index, now, early }) {
    useState(() => moveRecipientLink(action));
    const tabs = action.action === 'FILE' ? FILE_TABS : TABS;
    const [selected, selectTab] = useUrlTab('details', tabs.map(({ key }) => key));
    const showsFile = selected === 'file';
    // The file is read when its tab first opens, never before.
    const [fileOpened, setFileOpened] = useState(showsFile);
    if (showsFile && !fileOpened) setFileOpened(true);
    const lists = Object.fromEntries(Object.keys(ROW_ENDPOINTS)
        .map((kind) => [kind, rowCount(action, kind)]));
    // Dims an empty tab; no number is printed on a tab or in the all-tabs panel.
    const counts = {
        ...lists,
        fees: feeRows(action.fee).length,
    };
    let panel = null;
    if (selected === 'details') panel = <DetailsPanel action={action} client={client} coin={coin}
        index={index} now={now} />;
    else if (selected === 'fees') panel = <FeesPanel action={action} coin={coin} now={now} />;
    else if (selected === 'proof') {
        panel = <ProofPanel action={action} client={client} coin={coin} index={index} now={now} />;
    } else if (!showsFile) {
        panel = <BalanceList key={selected} client={client} coin={coin} index={index}
            kind={selected} count={lists[selected]} rows={action[selected]} counted={Boolean(action.counts)} prefetch={early.current} />;
    }
    return (
        <div className={styles.tabs}>
            <TabBar
                id="action-tabs"
                panelId="action-panel"
                items={tabs}
                value={selected}
                onChange={selectTab}
                counts={counts}
                moreCounts={false}
            />
            {panel}
            {fileOpened ? <FileContent action={action} client={client} coin={coin} hidden={!showsFile} /> : null}
        </div>
    );
}

function ActionContent({ data, client, coin, index, now, early }) {
    return (
        <>
            <ActionHeader action={data.action} client={client} coin={coin} index={index} now={now} />
            <ActionTabs action={data.action} client={client} coin={coin} index={index} now={now}
                early={early} />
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

    const early = useRef(null);

    useEffect(() => {
        if (data !== null) {
            setState({ data, error: null, loading: false });
            return undefined;
        }
        let active = true;
        setState({ data: null, error: null, loading: true });
        early.current = startLinkedRows(client, coin, index);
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
                        early={early}
                    />
                ) : null}
            </PageState>
        </main>
    );
}
