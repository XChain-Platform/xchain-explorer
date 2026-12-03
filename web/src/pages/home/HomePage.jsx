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
import { ChainBadge } from '@xchain-wallet/core/ui/ChainBadge.jsx';
import { ChevronRight } from 'lucide-react';
import { ActionDetails } from '../../actions/ActionDetails.jsx';
import { actionListPath } from '../../actions/actionListPath.js';
import { actionDetails } from '../../actions/details/index.js';
import { useFitSentence } from '../../actions/useFitSentence.js';
import { apiClient } from '../../api/client.js';
import { baseOf, btcCoin, NETWORK_LABELS } from '../../api/networks.js';
import { Card } from '../../parts/Card.jsx';
import { HeaderLine } from '../../parts/HeaderLine.jsx';
import { StatCard } from '../../parts/StatCard.jsx';
import { Tag } from '../../parts/Tag.jsx';
import { ago, amt, int } from '../../parts/format.js';
import partStyles from '../../parts/parts.module.css';
import { PageState } from '../../shell/PageState.jsx';
import { chainCoins, usePreference } from '../../shell/preferences.js';
import { chainDescriptor } from '../../shell/SearchResults.jsx';
import { blockHoldsPhrase } from './blockHolds.js';
import { loadHome, newestAcross } from './loadHome.js';
import { statCards } from './statCards.js';
import badgeLinkStyles from './actionBadgeLink.module.css';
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
    return <ChainBadge descriptor={chainDescriptor(coin)} size="sm" />;
}

function ListHead({ children }) {
    return <h2 className={styles.listTitle}>{children}</h2>;
}

function ActionBadge({ action, coin }) {
    const path = actionListPath(action);
    const badge = <Tag className={styles.actionBadge}>{action}</Tag>;

    if (path === null) return badge;
    return (
        <a
            className={badgeLinkStyles.link}
            href={`/${coin}/${path}`}
            aria-label={`${action} list`}
        >
            {badge}
        </a>
    );
}

function BlockList({ rows, legacyBase, viewCoin }) {
    return (
        <Card className={styles.listCard}>
            <ListHead>Latest Blocks</ListHead>
            <div className={styles.latestRows} role="list" aria-label="Latest Blocks">
                {rows.map((row) => (
                    <div
                        className={`${styles.latestRow} ${styles.blockRow}`}
                        role="listitem"
                        key={`${row.coin}:${row.block_index}`}
                    >
                        <span className={styles.blockIdentity}>
                            <Chain coin={row.coin} />
                            <a href={legacyHref(legacyBase, row.coin, `block/${row.block_index}`)}>
                                {int(row.block_index)}
                            </a>
                        </span>
                        <span className={styles.blockHolds}>{blockHoldsPhrase(row.actions)}</span>
                        <span className={`${styles.age} ${styles.nowrap}`}>
                            {ago(row.timestamp)}
                        </span>
                    </div>
                ))}
            </div>
            <a className={styles.viewAll} href={legacyHref(legacyBase, viewCoin, 'blocks')}>
                View all blocks
            </a>
        </Card>
    );
}

function LatestActionDetails({ row }) {
    const sentenceRef = useFitSentence();
    return (
        <span className={styles.actionDetails} ref={sentenceRef}>
            <ActionDetails
                coin={row.coin}
                fitManaged
                segments={actionDetails(row.action, row, row.coin)}
            />
        </span>
    );
}

function ActionList({ rows, legacyBase, viewCoin }) {
    return (
        <Card className={styles.listCard}>
            <ListHead>Latest Actions</ListHead>
            <div className={styles.latestRows} role="list" aria-label="Latest Actions">
                {rows.map((row) => (
                    <div
                        className={`${styles.latestRow} ${styles.actionRow}`}
                        role="listitem"
                        key={`${row.coin}:${row.action_index}`}
                    >
                        <ActionBadge action={row.action} coin={row.coin} />
                        <LatestActionDetails row={row} />
                        <span className={`${styles.age} ${styles.nowrap}`}>
                            {ago(row.timestamp)}
                        </span>
                        <a
                            className={partStyles.headerAction}
                            href={`/${row.coin}/action/${encodeURIComponent(row.action_index)}`}
                            aria-label={`View action ${row.action_index}`}
                        >
                            View <ChevronRight aria-hidden="true" size={16} />
                        </a>
                    </div>
                ))}
            </div>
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

function HomeContent({ network, result, legacyBase }) {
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
}) {
    const chain = usePreference('chain');
    const rows = usePreference('rows');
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
    }, [client, coins, network, revision, rows]);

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
                    />
                ) : null}
            </PageState>
        </main>
    );
}
