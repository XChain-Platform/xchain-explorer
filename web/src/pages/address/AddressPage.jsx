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

import { useEffect, useMemo, useState } from 'react';
import { AssetMark } from '@xchain-wallet/core/ui/AssetMark.jsx';

import { apiClient } from '../../api/client.js';
import { baseOf, networkOf } from '../../api/networks.js';
import { ListTab } from '../../lists/ListTab.jsx';
import { useTabCounts } from '../../lists/useTabCounts.js';
import { DataTable } from '../../parts/DataTable.jsx';
import { Panel } from '../../parts/Panel.jsx';
import { TabBar } from '../../parts/TabBar.jsx';
import { amt, int } from '../../parts/format.js';
import { PageState } from '../../shell/PageState.jsx';
import { AddressHeader } from './AddressHeader.jsx';
import { shareOfSupply } from './addressSheet.js';
import { ADDRESS_TABS, addressEndpoint } from './addressTabs.js';
import { loadAddress } from './loadAddress.js';
import styles from './address.module.css';

function dataTab(tab) {
    return Object.freeze({ ...tab, icon: tab.icon, endpoint: addressEndpoint(tab.key) });
}

const DATA_TABS = Object.freeze({
    visible: Object.freeze(ADDRESS_TABS.visible.map(dataTab)),
    more: Object.freeze(ADDRESS_TABS.more.map(dataTab)),
});
const ALL_TABS = Object.freeze([...DATA_TABS.visible, ...DATA_TABS.more]);

function chainId(coin) {
    const names = { BTC: 'bitcoin', DOGE: 'dogecoin', LTC: 'litecoin' };
    const base = baseOf(coin) ?? coin;
    return `${names[base] ?? base.toLowerCase()}-${networkOf(coin) ?? 'mainnet'}`;
}

function balanceRows(rows, coin) {
    return rows.map((balance) => {
        const share = `${shareOfSupply(balance.amount, balance.supply)}%`;
        return [
            <span className={styles.token} key="token">
                <AssetMark chainId={chainId(coin)} tick={balance.tick} size="sm" />
                <a
                    href={`/${coin}/token/${encodeURIComponent(balance.tick)}`}
                    title={balance.tick}
                >
                    {balance.tick}
                </a>
            </span>,
            <span className={styles.amount} key="amount">
                {amt(balance.amount, balance.decimals)}
                <span className={styles.phoneLine}>Share: {share}</span>
            </span>,
            share,
        ];
    });
}

export function BalancesPanel({ balances, coin, id, labelledBy }) {
    const rows = Array.isArray(balances?.data) ? balances.data : [];
    const total = Number.isFinite(Number(balances?.total)) ? Number(balances.total) : rows.length;
    return (
        <Panel id={id} labelledBy={labelledBy} headLeft="Token balances" headRight={`${int(total)} tokens`}>
            <DataTable
                className={`${styles.fixedLayout} ${styles.balanceTable}`}
                columns={[
                    { label: 'Token' },
                    { label: 'Amount', numeric: true },
                    { label: 'Share of supply', numeric: true },
                ]}
                rows={balanceRows(rows, coin)}
            />
        </Panel>
    );
}

function SelectedPanel({ selected, data, counts, responses, coin, address, client }) {
    if (selected === 'balances') {
        return <BalancesPanel balances={data.balances} coin={coin} id="address-panel" labelledBy="address-tabs" />;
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
    const [selected, setSelected] = useState('balances');
    const params = useMemo(() => ({ COIN: coin, QUERY: address }), [address, coin]);
    const countState = useTabCounts({
        visible: DATA_TABS.visible,
        more: DATA_TABS.more,
        params,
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
