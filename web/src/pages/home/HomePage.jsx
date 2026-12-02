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
import { AddressText } from '@xchain-wallet/core/ui/AddressText.jsx';
import { apiClient } from '../../api/client.js';
import { baseOf, btcCoin, NETWORK_LABELS } from '../../api/networks.js';
import { Card } from '../../parts/Card.jsx';
import { ChainChip } from '../../parts/ChainChip.jsx';
import { DataTable } from '../../parts/DataTable.jsx';
import { HeaderLine } from '../../parts/HeaderLine.jsx';
import { StatCard } from '../../parts/StatCard.jsx';
import { Tag } from '../../parts/Tag.jsx';
import { ago, amt, int } from '../../parts/format.js';
import { PageState } from '../../shell/PageState.jsx';
import { chainCoins, usePreference } from '../../shell/preferences.js';
import { Search } from '../../shell/Search.jsx';
import { chainDescriptor } from '../../shell/SearchResults.jsx';
import { loadHome, newestAcross } from './loadHome.js';
import { statCards } from './statCards.js';
import styles from './home.module.css';

const CHAIN_NAMES = Object.freeze({ BTC: 'Bitcoin', DOGE: 'Dogecoin', LTC: 'Litecoin' });
const OPEN_SETTINGS_EVENT = 'xchain-explorer:open-settings';
const CHANGE_BUTTON_STYLE = Object.freeze({
    appearance: 'none',
    padding: 0,
    border: 0,
    background: 'none',
    color: 'var(--xc-link)',
    font: 'inherit',
    textDecoration: 'underline',
});

function legacyHref(legacyBase, coin, path) {
    return `${legacyBase.replace(/\/$/, '')}/${coin}/${path}`;
}

function StatValue({ card }) {
    if (card.label === 'XCHAIN price') {
        return card.sub?.noTrades ? 'No trades yet' : (card.value ?? amt(null));
    }
    if (card.label === 'Latest blocks') return int(card.value?.height);
    if (card.label === 'Fees') {
        return `${int(card.value?.amount)} ${card.value?.unit}`;
    }
    return int(card.value);
}

function StatSub({ card }) {
    if (card.label === 'XCHAIN price') {
        return card.sub?.floor ? <>Floor {card.sub.floor}</> : null;
    }
    if (Array.isArray(card.sub)) {
        return card.sub.map((item) => (
            <span key={item.base}>
                {item.base} {card.label === 'Fees'
                    ? `${int(item.amount)} ${item.unit}`
                    : int(item.height)}
            </span>
        ));
    }
    return card.sub;
}

function HomeStats({ result }) {
    return (
        <section className={styles.stats} aria-label="Network statistics">
            {statCards(result).map((card) => {
                const hasSub = card.sub !== null && card.sub?.noTrades !== true;
                return (
                    <StatCard
                        className={styles.stat}
                        key={card.label}
                        label={card.label}
                        value={<StatValue card={card} />}
                        sub={hasSub ? (
                            <span className={styles.statSub}><StatSub card={card} /></span>
                        ) : null}
                    />
                );
            })}
        </section>
    );
}

function Chain({ coin }) {
    return <ChainChip descriptor={chainDescriptor(coin)} label={coin} />;
}

function AddressLink({ coin, value }) {
    return value ? (
        <a
            className={styles.addressLink}
            href={`/${coin}/address/${encodeURIComponent(value)}`}
            title={value}
        >
            <AddressText address={value} fit focusable={false} />
        </a>
    ) : <span className={styles.missingAddress}>{amt(null)}</span>;
}

function BlockList({ rows, legacyBase, viewCoin }) {
    const columns = [
        { key: 'chain', label: 'Chain', render: (row) => <Chain coin={row.coin} /> },
        {
            key: 'block', label: 'Block', numeric: true, render: (row) => (
                <a href={legacyHref(legacyBase, row.coin, `block/${row.block_index}`)}>
                    {int(row.block_index)}
                </a>
            ),
        },
        {
            key: 'age', label: 'Age', numeric: true, render: (row) => (
                <span className={styles.nowrap}>{ago(row.timestamp)}</span>
            ),
        },
    ];
    return (
        <Card title="Latest Blocks" className={styles.listCard}>
            <DataTable
                caption="Latest Blocks"
                className={`${styles.fixedLayout} ${styles.blockTable}`}
                columns={columns}
                rows={rows}
                rowKey={(row) => `${row.coin}:${row.block_index}`}
            />
            <a className={styles.viewAll} href={legacyHref(legacyBase, viewCoin, 'blocks')}>
                View all blocks
            </a>
        </Card>
    );
}

function Route({ row }) {
    return (
        <span className={styles.route}>
            <AddressLink coin={row.coin} value={row.source} />
            <span>to</span>
            <AddressLink coin={row.coin} value={row.destination} />
        </span>
    );
}

function ActionList({ rows, legacyBase, viewCoin }) {
    const columns = [
        { key: 'chain', label: 'Chain', render: (row) => <Chain coin={row.coin} /> },
        {
            key: 'action', label: 'Action', render: (row) => (
                <Tag><a href={`/${row.coin}/tx/${row.tx_hash}`}>{row.action}</a></Tag>
            ),
        },
        {
            key: 'amount', label: 'Amount', render: (row) => (
                <span className={`${styles.amount} ${styles.nowrap}`}>
                    {amt(row.action === 'ISSUE' ? null : row.amount)}{' '}
                    <a
                        className={styles.amountToken}
                        href={`/${row.coin}/token/${encodeURIComponent(row.tick)}`}
                        title={row.tick}
                    >
                        {row.tick}
                    </a>
                </span>
            ),
        },
        { key: 'route', label: 'From / to', render: (row) => <Route row={row} /> },
        {
            key: 'age', label: 'Age', numeric: true, render: (row) => (
                <span className={styles.nowrap}>{ago(row.timestamp)}</span>
            ),
        },
    ];
    return (
        <Card title="Latest Actions" className={styles.listCard}>
            <DataTable
                caption="Latest Actions"
                className={`${styles.fixedLayout} ${styles.actionTable}`}
                columns={columns}
                rows={rows}
                rowKey={(row) => `${row.coin}:${row.action_index}`}
            />
            <a className={styles.viewAll} href={legacyHref(legacyBase, viewCoin, 'actions')}>
                View all actions
            </a>
        </Card>
    );
}

function chainFilterLine(chains) {
    if (chains.length !== 1) return null;
    const name = CHAIN_NAMES[baseOf(chains[0].coin)];
    if (!name) return null;

    return (
        <>
            <span>{`Showing ${name} only.`}</span>{' '}
            <button
                type="button"
                style={CHANGE_BUTTON_STYLE}
                onClick={() => window.dispatchEvent(new Event(OPEN_SETTINGS_EVENT))}
            >
                Change
            </button>
        </>
    );
}

function HomeContent({ network, result, legacyBase, navigate }) {
    const successful = result.chains.filter((chain) => chain.ok);
    const blocks = newestAcross(successful.map((chain) => ({
        coin: chain.coin,
        rows: chain.blocks,
    })));
    const actions = newestAcross(successful.map((chain) => ({
        coin: chain.coin,
        rows: chain.latest,
    })));
    const viewCoin = result.chains[0]?.coin ?? btcCoin(network);

    return (
        <>
            <HeaderLine
                title={`XChain ${NETWORK_LABELS[network]} Explorer`}
                sub={chainFilterLine(result.chains)}
            />
            <section className={styles.searchSection} aria-label="Explorer search">
                <Card className={styles.searchCard}>
                    <Search className={styles.homeSearch} network={network} navigate={navigate} />
                </Card>
            </section>
            <HomeStats result={result} />
            <section className={styles.lists} aria-label="Latest network activity">
                <BlockList rows={blocks} legacyBase={legacyBase} viewCoin={viewCoin} />
                <ActionList rows={actions} legacyBase={legacyBase} viewCoin={viewCoin} />
            </section>
        </>
    );
}

export function HomePage({
    network,
    client = apiClient,
    config = {},
    legacyBase = config.legacyBase || '',
    navigate,
}) {
    const chain = usePreference('chain');
    const coins = useMemo(() => chainCoins(network), [chain, network]);
    const [revision, setRevision] = useState(0);
    const [state, setState] = useState({ loading: true, result: null, error: null });

    useEffect(() => {
        let active = true;
        setState({ loading: true, result: null, error: null });
        loadHome(client, network, coins).then(
            (result) => { if (active) setState({ loading: false, result, error: null }); },
            (error) => { if (active) setState({ loading: false, result: null, error }); },
        );
        return () => { active = false; };
    }, [client, coins, network, revision]);

    const errors = state.result?.chains.filter((chain) => !chain.ok) || [];
    return (
        <main className={styles.main}>
            <PageState
                loading={state.loading}
                error={state.error}
                errors={errors}
                onRetry={() => setRevision((value) => value + 1)}
            >
                {state.result ? (
                    <HomeContent
                        network={network}
                        result={state.result}
                        legacyBase={legacyBase}
                        navigate={navigate}
                    />
                ) : null}
            </PageState>
        </main>
    );
}
