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

import {
    Children,
    cloneElement,
    isValidElement,
    useEffect,
    useMemo,
    useRef,
    useState,
} from 'react';
import { ChainBadge } from '@xchain-wallet/core/ui/ChainBadge.jsx';
import { ActionDetails } from '../../actions/ActionDetails.jsx';
import { actionDetails } from '../../actions/details/index.js';
import { useFitSentence } from '../../actions/useFitSentence.js';
import { apiClient } from '../../api/client.js';
import { baseOf, btcCoin, NETWORK_LABELS } from '../../api/networks.js';
import { PageLink } from '../../links/FieldLink.jsx';
import { PagingBar } from '../../lists/PagingBar.jsx';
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
import { homePageCount, homeTotal, newestBlocksAcross } from './homePaging.js';
import {
    homeRowLimit,
    loadHome,
    loadHomeActionsPage,
    loadHomeBlocksPage,
    newestAcross,
} from './loadHome.js';
import { PriceAgreement } from '../prices/FeePrice.jsx';
import { usePriceRound } from '../prices/priceRound.js';
import { statCards } from './statCards.js';
import styles from './home.module.css';

const CHAIN_NAMES = Object.freeze({ BTC: 'Bitcoin', DOGE: 'Dogecoin', LTC: 'Litecoin' });
const OPEN_SETTINGS_EVENT = 'xchain-explorer:open-settings';
const CHANGE_BUTTON_STYLE = Object.freeze({
    appearance: 'none',
    padding: 0,
    border: 0,
    background: 'none',
    font: 'inherit',
});

export function pageHref(coin, path) {
    return `/${coin}/${path}`;
}

const PRICE_LABELS = new Set(['XCHAIN price', 'XCHAIN fee price']);

function BlockHeight({ block }) {
    return (
        <PageLink kind="block" value={block?.height} coin={block?.coin}>{int(block?.height)}</PageLink>
    );
}

function StatValue({ card }) {
    if (PRICE_LABELS.has(card.label)) {
        return card.sub?.noTrades ? 'No trades yet' : (card.value ?? amt(null));
    }
    if (card.label === 'Latest blocks') return <BlockHeight block={card.value} />;
    if (card.label === 'Fees') {
        return `${int(card.value?.amount)} ${card.value?.unit}`;
    }
    return int(card.value);
}

function PendingLink({ network, pending }) {
    const count = int(pending);
    return (
        <a href={`/${network}/mempool`} aria-label={`${count} pending ${pending === 1 ? 'action' : 'actions'}`}>
            {`${count} pending`}
        </a>
    );
}

// An unknown count keeps its line empty, so nothing moves when it arrives.
function ActionsSub({ card, network }) {
    const link = card.pending === null
        ? null
        : <PendingLink network={network} pending={card.pending} />;
    return (
        <span className={styles.subLines}>
            <span>{card.sub}</span>
            {link ?? <span aria-hidden="true">{'\u00a0'}</span>}
        </span>
    );
}

function usePendingReads({ pendingRead = null }) {
    const [arrived, setArrived] = useState(null);
    useEffect(() => {
        if (!pendingRead) return undefined;
        let active = true;
        pendingRead.then((reads) => { if (active) setArrived({ pendingRead, reads }); });
        return () => { active = false; };
    }, [pendingRead]);
    return arrived?.pendingRead === pendingRead ? arrived.reads : null;
}

function StatSub({ card, coin, network }) {
    if (card.label === 'Actions') return <ActionsSub card={card} network={network} />;
    if (PRICE_LABELS.has(card.label)) {
        const floor = card.sub?.floor ? <>Floor {card.sub.floor}</> : null;
        if (!card.sub?.round) return floor;
        return (
            <span className={styles.subLines}>
                {floor ? <span>{floor}</span> : null}
                <PriceAgreement round={card.sub.round} coin={coin} />
            </span>
        );
    }
    if (Array.isArray(card.sub)) {
        return card.sub.map((item) => (
            <span key={item.base}>
                {item.base} {card.label === 'Fees'
                    ? `${int(item.amount)} ${item.unit}`
                    : <BlockHeight block={item} />}
            </span>
        ));
    }
    return card.sub;
}

function HomeStats({ network, result, viewCoin }) {
    const currency = usePreference('fiat');
    const price = usePriceRound(result);
    const pendingReads = usePendingReads(result);
    return (
        <section className={styles.stats} aria-label="Network statistics">
            {statCards({ ...result, ...price, pendingReads }, currency).map((card) => {
                const hasSub = card.sub !== null && card.sub?.noTrades !== true;
                return (
                    <StatCard
                        className={styles.stat}
                        key={card.label}
                        label={card.label}
                        value={<StatValue card={card} />}
                        sub={hasSub ? (
                            <span className={styles.statSub}>
                                <StatSub card={card} coin={viewCoin} network={network} />
                            </span>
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

function ListHead({ children, href, label }) {
    return (
        <div className={styles.listHead}>
            <h2 className={styles.listTitle}>{children}</h2>
            <a className={partStyles.viewButton} href={href} aria-label={label}>
                View all
            </a>
        </div>
    );
}

function pagingState(page, pages, loading) {
    return {
        page,
        pages,
        hasPrev: !loading && page > 1,
        hasNext: !loading && page < pages,
    };
}

function CardPagingBar(props) {
    const bar = PagingBar(props);
    return cloneElement(bar, {}, Children.map(bar.props.children, (child) => (
        isValidElement(child) && child.type === 'nav'
            ? cloneElement(child, { role: 'group' })
            : child
    )));
}

function useBottomPaging(page, onPage) {
    const cardTop = useRef(null);
    const pendingPage = useRef(null);

    useEffect(() => {
        if (pendingPage.current !== page) return;
        pendingPage.current = null;
        cardTop.current?.parentElement?.scrollIntoView?.({ block: 'start' });
    }, [page]);

    const selectBottomPage = (nextPage) => {
        pendingPage.current = nextPage;
        onPage(nextPage);
    };

    return { cardTop, selectBottomPage };
}

function BlockList({ pageState, total, viewCoin, onPage }) {
    const { cardTop, selectBottomPage } = useBottomPaging(pageState.page, onPage);

    return (
        <Card className={styles.listCard}>
            <span ref={cardTop} className={styles.cardTop} aria-hidden="true" />
            <ListHead
                href={pageHref(viewCoin, 'blocks')}
                label="View all blocks"
            >
                Latest Blocks
            </ListHead>
            <div className={styles.pagingTop}>
                <CardPagingBar
                    state={pagingState(pageState.page, pageState.pages, pageState.loading)}
                    total={total}
                    onPage={onPage}
                    results={false}
                />
            </div>
            {pageState.error ? <p role="alert">This list could not be loaded.</p> : null}
            <div
                className={styles.latestRows}
                role="list"
                aria-label="Latest Blocks"
                aria-busy={pageState.loading ? 'true' : undefined}
            >
                {pageState.rows.map((row) => (
                    <div
                        className={`${styles.latestRow} ${styles.blockRow}`}
                        role="listitem"
                        key={`${row.coin}:${row.block_index}`}
                    >
                        <span className={styles.blockIdentity}>
                            <Chain coin={row.coin} />
                            <a href={pageHref(row.coin, `block/${row.block_index}`)}>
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
            <div className={styles.pagingBottom}>
                <CardPagingBar
                    state={pagingState(pageState.page, pageState.pages, pageState.loading)}
                    total={total}
                    onPage={selectBottomPage}
                    results={false}
                />
            </div>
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

function ActionList({ pageState, total, viewCoin, onPage }) {
    const { cardTop, selectBottomPage } = useBottomPaging(pageState.page, onPage);

    return (
        <Card className={styles.listCard}>
            <span ref={cardTop} className={styles.cardTop} aria-hidden="true" />
            <ListHead
                href={pageHref(viewCoin, 'actions')}
                label="View all actions"
            >
                Latest Actions
            </ListHead>
            <div className={styles.pagingTop}>
                <CardPagingBar
                    state={pagingState(pageState.page, pageState.pages, pageState.loading)}
                    total={total}
                    onPage={onPage}
                    results={false}
                />
            </div>
            {pageState.error ? <p role="alert">This list could not be loaded.</p> : null}
            <div
                className={styles.latestRows}
                role="list"
                aria-label="Latest Actions"
                aria-busy={pageState.loading ? 'true' : undefined}
            >
                {pageState.rows.map((row, index) => (
                    <div
                        className={`${styles.latestRow} ${styles.actionRow}`}
                        role="listitem"
                        key={`${row.coin}:${row.action_index}:${index}`}
                    >
                        <Tag className={styles.actionBadge}>{row.action}</Tag>
                        <LatestActionDetails row={row} />
                        <span className={`${styles.age} ${styles.nowrap}`}>
                            {ago(row.timestamp)}
                        </span>
                        <a
                            className={partStyles.viewButton}
                            href={`/${row.coin}/action/${encodeURIComponent(row.action_index)}`}
                            aria-label={`View action ${row.action_index}`}
                        >
                            View
                        </a>
                    </div>
                ))}
            </div>
            <div className={styles.pagingBottom}>
                <CardPagingBar
                    state={pagingState(pageState.page, pageState.pages, pageState.loading)}
                    total={total}
                    onPage={selectBottomPage}
                    results={false}
                />
            </div>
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
                data-link-text
                style={CHANGE_BUTTON_STYLE}
                onClick={() => window.dispatchEvent(new Event(OPEN_SETTINGS_EVENT))}
            >
                Change
            </button>
        </>
    );
}

function HomeContent({ client, network, result }) {
    const successful = result.chains.filter((chain) => chain.ok);
    const size = homeRowLimit();
    const blockTotals = successful.map(({ blocksTotal, blocks }) => (
        Number.isFinite(Number(blocksTotal)) ? blocksTotal : blocks.length
    ));
    const actionTotals = successful.map(({ actionsTotal, latest }) => (
        Number.isFinite(Number(actionsTotal)) ? actionsTotal : latest.length
    ));
    const blockTotal = homeTotal(blockTotals);
    const actionTotal = homeTotal(actionTotals);
    const [blocks, setBlocks] = useState(() => ({
        error: null,
        keys: null,
        loading: false,
        offsets: successful.map(() => 0),
        page: 1,
        pages: homePageCount(blockTotals, size),
        rows: newestBlocksAcross(successful.map((chain) => ({
            coin: chain.coin,
            rows: chain.blocks,
        })), size),
    }));
    const [actions, setActions] = useState(() => ({
        error: null,
        keys: null,
        loading: false,
        offsets: successful.map(() => 0),
        page: 1,
        pages: homePageCount(actionTotals, size),
        rows: newestAcross(successful.map((chain) => ({
            coin: chain.coin,
            rows: chain.latest,
        }))),
    }));
    const viewCoin = result.chains[0]?.coin ?? btcCoin(network);
    const selectBlockPage = async (page) => {
        if (blocks.loading || page === blocks.page) return;
        let direction = page < blocks.page ? 'previous' : 'next';
        if (page === 1) direction = 'first';
        if (page === blocks.pages) direction = 'last';
        setBlocks((current) => ({ ...current, error: null, loading: true }));
        try {
            const next = await loadHomeBlocksPage(
                client,
                successful,
                direction,
                blocks.offsets,
                blocks.rows,
                size,
                blocks,
            );
            setBlocks((current) => ({
                ...current,
                error: null,
                keys: next.keys,
                loading: false,
                offsets: next.offsets,
                page,
                pages: next.pages,
                rows: next.rows,
            }));
        } catch (error) {
            setBlocks((current) => ({ ...current, error, loading: false }));
        }
    };
    const selectActionPage = async (page) => {
        if (actions.loading || page === actions.page) return;
        let direction = page < actions.page ? 'previous' : 'next';
        if (page === 1) direction = 'first';
        if (page === actions.pages) direction = 'last';
        setActions((current) => ({ ...current, error: null, loading: true }));
        try {
            const next = await loadHomeActionsPage(
                client,
                successful,
                direction,
                actions.offsets,
                actions.rows,
                size,
                actions,
            );
            setActions((current) => ({
                ...current,
                error: null,
                keys: next.keys,
                loading: false,
                offsets: next.offsets,
                page,
                rows: next.rows,
            }));
        } catch (error) {
            setActions((current) => ({ ...current, error, loading: false }));
        }
    };

    return (
        <>
            <HeaderLine
                title={`XChain ${NETWORK_LABELS[network]} Explorer`}
                sub={chainFilterLine(result.chains)}
            />
            <HomeStats network={network} result={result} viewCoin={viewCoin} />
            <section className={styles.lists} aria-label="Latest network activity">
                <BlockList
                    pageState={blocks}
                    total={blockTotal}
                    viewCoin={viewCoin}
                    onPage={selectBlockPage}
                />
                <ActionList
                    pageState={actions}
                    total={actionTotal}
                    viewCoin={viewCoin}
                    onPage={selectActionPage}
                />
            </section>
        </>
    );
}

export function HomePage({
    network,
    client = apiClient,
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
                        key={`${network}:${coins.join(',')}:${rows}:${revision}`}
                        client={client}
                        network={network}
                        result={state.result}
                    />
                ) : null}
            </PageState>
        </main>
    );
}
