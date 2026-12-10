/*********************************************************************
 *
 * Copyright © 2025-2026 Dankest, LLC
 * Based on XChain Platform by Dankest, LLC - https://dankest.llc
 *
 * SPDX-License-Identifier: AGPL-3.0-or-later
 *
 * This file is part of XChain Platform. Licensed under the GNU Affero
 * General Public License v3.0 or later; see LICENSE.md. A commercial
 * license (without AGPL source-disclosure terms) is available -
 * contact legal@dankest.llc.
 *
 ********************************************************************/

import { useEffect, useMemo, useRef, useState } from 'react';

import { TokenIcon } from '../../actions/TokenIcon.jsx';
import { apiClient } from '../../api/client.js';
import { baseOf } from '../../api/networks.js';
import { ListTab } from '../../lists/ListTab.jsx';
import { PagingBar } from '../../lists/PagingBar.jsx';
import { useTabCounts } from '../../lists/useTabCounts.js';
import listStyles from '../../lists/listTab.module.css';
import { fiat } from '../../money/fiat.js';
import { DataTable } from '../../parts/DataTable.jsx';
import { Panel } from '../../parts/Panel.jsx';
import { TabBar } from '../../parts/TabBar.jsx';
import { useUrlPage, useUrlTab } from '../../shell/urlState.js';
import { amt, int } from '../../parts/format.js';
import partStyles from '../../parts/parts.module.css';
import { PageState } from '../../shell/PageState.jsx';
import { AddressHeader } from './AddressHeader.jsx';
import { ADDRESS_TABS, addressEndpoint } from './addressTabs.js';
import {
    ADDRESS_COUNTS_ENDPOINT,
    addressParams,
    loadAddress,
} from './loadAddress.js';
import styles from './address.module.css';

function dataTab(tab) {
    return Object.freeze({ ...tab, icon: tab.icon, endpoint: addressEndpoint(tab.key) });
}

const DATA_TABS = Object.freeze({
    visible: Object.freeze(ADDRESS_TABS.visible.map(dataTab)),
    more: Object.freeze(ADDRESS_TABS.more.map(dataTab)),
});
const ALL_TABS = Object.freeze([...DATA_TABS.visible, ...DATA_TABS.more]);

const BALANCE_PAGE_SIZE = 25;
const DASH = '–';

function balanceValue(balance) {
    const amount = Number(balance.amount);
    const price = Number(balance.coin_price);
    return Number.isFinite(amount) && Number.isFinite(price) ? amount * price : 0;
}

function sortedBalances(rows) {
    return rows.map((balance) => ({ ...balance, value: balanceValue(balance) })).sort((left, right) => (
        right.value - left.value
        || Number(right.amount) - Number(left.amount)
        || String(left.tick).localeCompare(String(right.tick))
    ));
}

function portfolioCell(value, totalValue) {
    if (totalValue === 0) return <span className={styles.portfolioShare}>{DASH}</span>;
    const percent = (value / totalValue) * 100;
    return (
        <span className={styles.portfolioShare}>
            <span className={styles.portfolioTrack} aria-hidden="true">
                <span className={styles.portfolioBar} style={{ width: `${percent}%` }} />
            </span>
            <span>{percent.toFixed(2)}%</span>
        </span>
    );
}

function balanceRows(rows, coin, network, totalValue) {
    return rows.map((balance) => {
        const href = `/${coin}/token/${encodeURIComponent(balance.tick)}`;
        return [
            <a className={styles.token} href={href} title={balance.tick} key="token">
                <TokenIcon coin={coin} tick={balance.tick} />
                {balance.tick}
            </a>,
            amt(balance.amount, balance.decimals),
            amt(balance.coin_price),
            amt(balance.value),
            fiat(balance.value, network?.coin?.price?.usd),
            portfolioCell(balance.value, totalValue),
            <a
                aria-label={`View ${balance.tick}`}
                className={partStyles.viewButton}
                href={href}
                key="view"
            >
                View
            </a>,
        ];
    });
}

function balanceResultText(loaded, total) {
    return total > loaded
        ? `${int(loaded)} of ${int(total)} tokens`
        : `${int(total)} ${total === 1 ? 'token' : 'tokens'}`;
}

function BalancePaging({ state, loaded, total, onPage }) {
    return (
        <div className={styles.balancePaging}>
            <PagingBar state={state} total={loaded} onPage={onPage} results={false} />
            <span className={styles.balanceResults}>{balanceResultText(loaded, total)}</span>
        </div>
    );
}

export function BalancesPanel({ balances, coin, network, id, labelledBy }) {
    const [page, setPage] = useUrlPage();
    const panelTop = useRef(null);
    const rows = Array.isArray(balances?.data) ? balances.data : [];
    const total = Number.isFinite(Number(balances?.total)) ? Number(balances.total) : rows.length;
    const sorted = useMemo(() => sortedBalances(rows), [rows]);
    const pages = Math.max(1, Math.ceil(sorted.length / BALANCE_PAGE_SIZE));
    const currentPage = Math.min(page, pages);
    const state = {
        page: currentPage,
        pages,
        hasPrev: currentPage > 1,
        hasNext: currentPage < pages,
    };
    const totalValue = sorted.reduce((sum, balance) => sum + balance.value, 0);
    const visible = sorted.slice(
        (currentPage - 1) * BALANCE_PAGE_SIZE,
        currentPage * BALANCE_PAGE_SIZE,
    );
    const unit = baseOf(coin) ?? coin;
    const selectBottomPage = (nextPage) => {
        panelTop.current?.parentElement?.scrollIntoView?.({ block: 'start' });
        setPage(nextPage);
    };
    return (
        <Panel id={id} labelledBy={labelledBy} className={listStyles.listPanel}>
            <span ref={panelTop} className={listStyles.panelTop} aria-hidden="true" />
            <BalancePaging state={state} loaded={sorted.length} total={total} onPage={setPage} />
            <div className={listStyles.tableWrapper}>
                <DataTable
                    className={`${styles.fixedLayout} ${styles.balanceTable}`}
                    columns={[
                        { label: 'Token' },
                        { label: 'Amount', numeric: true },
                        { label: `Price (${unit})`, numeric: true },
                        { label: `Value (${unit})`, numeric: true },
                        { label: 'Value (USD)', numeric: true },
                        { label: '% of portfolio', numeric: true },
                        { label: 'View', numeric: true },
                    ]}
                    rows={balanceRows(visible, coin, network, totalValue)}
                />
            </div>
            <BalancePaging
                state={state}
                loaded={sorted.length}
                total={total}
                onPage={selectBottomPage}
            />
        </Panel>
    );
}

function SelectedPanel({ selected, data, counts, responses, coin, address, client }) {
    if (selected === 'balances') {
        return (
            <BalancesPanel
                balances={data.balances}
                coin={coin}
                network={data.network}
                id="address-panel"
                labelledBy="address-tabs"
            />
        );
    }
    const tab = ALL_TABS.find(({ key }) => key === selected) ?? DATA_TABS.visible[1];
    return (
        <ListTab
            id="address-panel"
            labelledBy="address-tabs"
            tab={tab}
            subject="address"
            params={{ COIN: coin, QUERY: address }}
            count={counts[tab.key]}
            response={responses[tab.key] ?? null}
            client={client}
        />
    );
}

export function AddressView({ coin, address, data, client = apiClient }) {
    const [selected, setSelected] = useUrlTab('balances', ALL_TABS.map(({ key }) => key));
    const params = useMemo(() => addressParams(coin, address), [address, coin]);
    const countState = useTabCounts({
        visible: DATA_TABS.visible,
        more: DATA_TABS.more,
        params,
        countsEndpoint: ADDRESS_COUNTS_ENDPOINT,
        subjectKey: `address:${coin}:${address}`,
        initialResponses: { balances: data.balances },
        initialCounts: { history: data.historyTotal },
        client,
    });

    return (
        <main className={styles.page}>
            <AddressHeader
                coin={coin}
                address={address}
                info={data.info}
                network={data.network}
                historyFirst={data.historyFirst}
            />
            <TabBar
                id="address-tabs"
                panelId="address-panel"
                items={ALL_TABS}
                value={selected}
                onChange={setSelected}
                counts={countState.counts}
                onMoreOpen={countState.onMoreOpen}
            />
            <SelectedPanel
                selected={selected}
                data={data}
                counts={countState.counts}
                responses={countState.responses}
                coin={coin}
                address={address}
                client={client}
            />
        </main>
    );
}

export function AddressPage({ coin, id, address = id, client = apiClient }) {
    const [state, setState] = useState({ loading: true, data: null, error: null });

    useEffect(() => {
        let active = true;
        setState({ loading: true, data: null, error: null });
        loadAddress(client, coin, address).then(
            (data) => { if (active) setState({ loading: false, data, error: null }); },
            (error) => { if (active) setState({ loading: false, data: null, error }); },
        );
        return () => { active = false; };
    }, [address, client, coin]);

    return (
        <PageState
            loading={state.loading}
            notFound={state.data?.miss === true}
            error={state.error}
        >
            {state.data && !state.data.miss
                ? <AddressView coin={coin} address={address} data={state.data} client={client} />
                : null}
        </PageState>
    );
}
