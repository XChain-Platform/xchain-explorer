// Copyright © 2025-2026 Dankest, LLC
// Based on XChain Platform by Dankest, LLC - https://dankest.llc
//
// SPDX-License-Identifier: AGPL-3.0-or-later
//
// This file is part of XChain Platform. Licensed under the GNU Affero
// General Public License v3.0 or later; see LICENSE.md. A commercial
// license (without AGPL source-disclosure terms) is available -
// contact legal@dankest.llc.

import { useState } from 'react';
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
import { nestedSections } from './actionSheet.js';
import styles from './action.module.css';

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
    return section.columns.map(column => ({
        ...column,
        render(row) {
            const value = row[column.key];
            const text = value !== null && typeof value === 'object'
                ? JSON.stringify(value) : String(value ?? '');
            return <span className={styles.mono}>{text}</span>;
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
        numberCell('Block', 'block_index'), numberCell('Checkpoint seq', 'checkpoint_seq'),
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

function NestedSection({ coin, section }) {
    const [showAll, setShowAll] = useState(false);
    if (section.kind === 'json') {
        return (
            <div className={styles.nested}>
                <h2>{section.title}</h2>
                <details className={styles.structuredData}>
                    <summary>View data</summary>
                    <pre>{JSON.stringify(section.value, null, 2)}</pre>
                </details>
            </div>
        );
    }
    const limited = section.kind === 'actions' && section.rows.length > 50 && !showAll;
    const rows = limited ? section.rows.slice(0, 50) : section.rows;
    return (
        <div className={styles.nested}>
            <h2>{section.title}</h2>
            <DataTable columns={nestedColumns(section)} context={{ coin }} rows={rows} />
            {limited ? (
                <button className={styles.showAll} type="button" onClick={() => setShowAll(true)}>
                    Show all {int(section.rows.length)}
                </button>
            ) : null}
        </div>
    );
}

export function NestedSections({ action, coin }) {
    return nestedSections(action).map(section => (
        <NestedSection coin={coin} key={section.key} section={section} />
    ));
}
