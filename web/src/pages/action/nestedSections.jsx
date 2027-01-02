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
import {
    actionCell,
    amountCell,
    detailsCell,
    numberCell,
    textCell,
    tokenCell,
} from '../../lists/cells.jsx';
import { DataTable } from '../../parts/DataTable.jsx';
import { int } from '../../parts/format.js';
import { fieldLink, USER_PARTS } from '../../links/fieldLinks.js';
import { PagingBar } from '../../lists/PagingBar.jsx';
import { listPageSize, pagerState } from '../../lists/listPaging.js';
import { usePreference } from '../../shell/preferences.js';
import listStyles from '../../lists/listTab.module.css';
import { nestedSections } from './actionSheet.js';
import styles from './action.module.css';

function valueLabel(key) {
    const phrase = String(key).replaceAll('_', ' ');
    return phrase.charAt(0).toUpperCase() + phrase.slice(1);
}

// Draws a value with its parts. The name it stands under tells what each part leads to;
// without a name or a context the words are the sender's and stay text.
export function StructuredValue({ value, name = null, context = null }) {
    const inner = USER_PARTS.has(name) ? null : context;
    if (Array.isArray(value)) {
        return (
            <ol className={styles.structuredList}>
                {value.map((item, index) => (
                    <li key={typeof item === 'object' ? index : `${index}:${String(item)}`}>
                        <StructuredValue name={name} value={item} context={inner} />
                    </li>
                ))}
            </ol>
        );
    }
    if (value !== null && typeof value === 'object') {
        const own = inner && { ...inner, part: name, records: [value, ...inner.records] };
        return (
            <dl className={styles.structuredFields}>
                {Object.entries(value).map(([key, item]) => (
                    <div key={key}>
                        <dt>{valueLabel(key)}</dt>
                        <dd><StructuredValue name={key} value={item} context={own} /></dd>
                    </div>
                ))}
            </dl>
        );
    }
    const link = inner && name !== null ? fieldLink(name, value, inner) : null;
    if (link) return <a className={styles.mono} href={link.href}>{String(value)}</a>;
    return <span className={styles.mono}>{String(value ?? '')}</span>;
}

function actionIndexCell(label, key = 'action_index') {
    return {
        label,
        key,
        width: '8rem',
        render(row, index, { coin } = {}) {
            const value = row[key];
            if (value === null || value === undefined || value === '') return null;
            return <a href={`/${coin}/action/${encodeURIComponent(value)}`}>{int(value)}</a>;
        },
    };
}

function genericColumns(section) {
    const plain = USER_PARTS.has(section.key);
    return section.columns.map(column => ({
        ...column,
        render(row, index, context) {
            const own = plain ? null : { ...context, part: section.key, records: [row, ...context.records] };
            return <StructuredValue name={column.key} value={row[column.key]} context={own} />;
        },
    }));
}

function emittedChildCell() {
    return {
        label: 'Child action',
        key: 'action_index',
        width: '8rem',
        render(row, index, { coin } = {}) {
            const value = row.action_index;
            if (value === null || value === undefined || value === '') return 'internal';
            return <a href={`/${coin}/action/${encodeURIComponent(value)}`}>{int(value)}</a>;
        },
    };
}

function sectionBlockCell() {
    return {
        label: 'Block',
        key: 'block_index',
        width: '8rem',
        render(row, index, { coin } = {}) {
            const block = row.block_index;
            if (block === null || block === undefined || block === '') return null;
            const pageCoin = String(coin ?? '').toUpperCase();
            const prefix = /^[TR]/.test(pageCoin) ? pageCoin.charAt(0) : '';
            const chainCoin = `${prefix}${String(row.chain ?? '')}`;
            return <a href={`/${encodeURIComponent(chainCoin)}/block/${encodeURIComponent(block)}`}>
                {int(block)}
            </a>;
        },
    };
}

function nestedColumns(section) {
    if (section.kind === 'actions') return [
        actionIndexCell('Action index'), actionCell('Action'), detailsCell('Details'), textCell('Status', 'status'),
    ];
    if (section.kind === 'emissions') return [
        numberCell('#', 'row_number'), actionCell('Emitted action', 'emitted_action'),
        emittedChildCell(),
    ];
    if (section.kind === 'airdrops') return [
        numberCell('#', 'row_number'), actionIndexCell('List', 'list_action_index'),
        tokenCell('Token', 'tick'), amountCell('Amount', 'amount'),
        textCell('Memo', 'memo'), textCell('Status', 'status'),
    ];
    if (section.kind === 'sections') return [
        numberCell('#', 'section_index'), textCell('Chain', 'chain'),
        sectionBlockCell(), numberCell('Checkpoint seq', 'checkpoint_seq'),
        numberCell('Snapshot block', 'snapshot_block'), textCell('State root', 'state_root'),
        textCell('Block merkle root', 'block_merkle_root'), textCell('Status', 'status'),
    ];
    if (section.kind === 'signers' || section.kind === 'signatures') return [
        textCell('Pubkey', 'pubkey'), textCell('Signature', 'signature'),
    ];
    if (section.kind === 'outcome-labels') return [
        numberCell('Outcome', 'outcome'), textCell('Label', 'label'),
    ];
    return genericColumns(section);
}

// Draws rows between the same pager bars the list tabs carry.
function PagedRows({ total, page, size, onPage, children }) {
    const bar = total > 0
        ? <PagingBar state={pagerState(total, page, size)} total={total} onPage={onPage} /> : null;
    return (
        <>
            <span className={listStyles.panelTop} aria-hidden="true" />
            {bar}
            <div className={listStyles.tableWrapper}>{children}</div>
            {bar}
        </>
    );
}

// The page of a nested list under the rows-per-page setting, back to 1 when it changes.
function useRowsPage() {
    const size = listPageSize(usePreference('rows'));
    const [turned, setTurned] = useState({ size, page: 1 });
    const page = turned.size === size ? turned.page : 1;
    return [size, page, (next) => setTurned({ size, page: next })];
}

function NestedSection({ section, context }) {
    const [size, page, setPage] = useRowsPage();
    if (section.kind === 'json') {
        return (
            <div className={styles.nested}>
                <h2>{section.title}</h2>
                <StructuredValue name={section.key} value={section.value} context={context} />
            </div>
        );
    }
    const rows = section.rows.slice((page - 1) * size, page * size);
    return (
        <div className={styles.nested}>
            <h2>{section.title}</h2>
            <PagedRows total={section.rows.length} page={page} size={size} onPage={setPage}>
                <DataTable columns={nestedColumns(section)} context={context} rows={rows} />
            </PagedRows>
        </div>
    );
}

const REMOTE_TITLES = Object.freeze({
    actions: 'Batch actions',
    airdrops: 'Airdrops',
    emissions: 'Emissions',
    sections: 'Sections',
    signers: 'Signers',
    signatures: 'Signatures',
    issues: 'Issues',
});

function RemoteNestedSection({ client, coin, index, kind, total, context }) {
    const [size, page, setPage] = useRowsPage();
    const [loaded, setLoaded] = useState({ page: null, rows: [], error: null });
    const [revision, setRevision] = useState(0);
    useEffect(() => {
        let current = true;
        setLoaded({ page: null, rows: [], error: null });
        client.read('action', { COIN: coin, INDEX: index }, {
            query: { view: 'rows', section: kind, limit: size, page },
        }).then(
            result => {
                if(current) setLoaded({
                    page,
                    rows: Array.isArray(result?.data) ? result.data : [],
                    error: null,
                });
            },
            error => { if(current) setLoaded({ page, rows: [], error }); },
        );
        return () => { current = false; };
    }, [client, coin, index, kind, page, revision, size]);
    const current = loaded.page === page;
    const rows = current ? loaded.rows : [];
    const section = nestedSections({ [kind]: rows })[0];
    const loading = !current;
    const error = current ? loaded.error : null;
    return (
        <div className={styles.nested}>
            <h2>{section?.title ?? REMOTE_TITLES[kind] ?? valueLabel(kind)}</h2>
            {loading ? <p role="status">Loading {kind}...</p> : null}
            {error ? (
                <p role="alert">
                    Could not load {kind}.{' '}
                    <button type="button" onClick={() => {
                        setLoaded({ page: null, rows: [], error: null });
                        setRevision(value => value + 1);
                    }}>Try again</button>
                </p>
            ) : null}
            <PagedRows total={total} page={page} size={size} onPage={setPage}>
                {section && !error
                    ? <DataTable columns={nestedColumns(section)} context={context} rows={section.rows} />
                    : null}
            </PagedRows>
        </div>
    );
}

export function NestedSections({ action, client, coin, index, now }) {
    const context = { coin, now, records: [action], self: action.action_index };
    const local = nestedSections(action);
    const incompleteKeys = new Set(local
        .filter(section => Number.isFinite(Number(action.counts?.[section.key]))
            && section.rows?.length < Number(action.counts[section.key]))
        .map(section => section.key));
    const localKeys = new Set(local
        .filter(section => !incompleteKeys.has(section.key))
        .map(section => section.key));
    const remoteKinds = ['actions', 'airdrops', 'emissions', 'sections', 'signers', 'signatures', 'issues']
        .filter(kind => !localKeys.has(kind) && Number(action.counts?.[kind]) > 0);
    return <>
        {local.filter(section => !incompleteKeys.has(section.key)).map(section => (
        <NestedSection context={context} key={section.key} section={section} />
        ))}
        {remoteKinds.map(kind => (
            <RemoteNestedSection context={context} client={client} coin={coin} index={index} kind={kind}
                total={Number(action.counts[kind])} key={kind} />
        ))}
    </>;
}
