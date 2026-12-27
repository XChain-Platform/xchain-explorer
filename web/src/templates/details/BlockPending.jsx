// Copyright © 2025-2026 Dankest, LLC
// SPDX-License-Identifier: AGPL-3.0-or-later

import { AddressText } from '@xchain-wallet/core/ui/AddressText.jsx';
import { DataTable } from '../../parts/DataTable.jsx';
import { Panel } from '../../parts/Panel.jsx';
import { Tag } from '../../parts/Tag.jsx';
import { listPageSize, pagerState } from '../../lists/listPaging.js';
import listStyles from '../../lists/listTab.module.css';
import { PagingBar } from '../../lists/PagingBar.jsx';
import { usePreference } from '../../shell/preferences.js';
import { useBoundedUrlPage } from '../../shell/urlState.js';
import styles from './blockPending.module.css';

function transactionHref(coin, hash) {
    return `/${coin}/tx/${encodeURIComponent(hash)}`;
}

export function BlockPending({ coin, record }) {
    const rows = record.transactions ?? [];
    const size = listPageSize(usePreference('rows'));
    const [page, setPage] = useBoundedUrlPage(rows.length, size);
    const pager = rows.length > 0
        ? <PagingBar state={pagerState(rows.length, page, size)} total={rows.length} onPage={setPage} />
        : null;
    const columns = [
        {
            label: 'Transaction', key: 'tx_hash', width: '12rem', render: (row) => (
                <a href={transactionHref(coin, row.tx_hash)} title={row.tx_hash}>
                    <AddressText address={row.tx_hash} />
                </a>
            ),
        },
        { label: 'Action', key: 'action', width: '7rem', render: (row) => <Tag>{row.action}</Tag> },
        { label: 'Status', key: 'status', width: '6rem', render: () => <Tag>Pending</Tag> },
    ];

    return (
        <Panel className={listStyles.listPanel}>
            <span className={listStyles.panelTop} aria-hidden="true" />
            {pager}
            {rows.length > 0 ? (
                <div className={listStyles.tableWrapper}>
                    <DataTable className={styles.pendingTable} columns={columns}
                        rows={rows.slice((page - 1) * size, page * size)} rowKey="tx_hash" />
                </div>
            ) : <p>No XChain transactions were decoded in this block.</p>}
            {pager}
        </Panel>
    );
}
