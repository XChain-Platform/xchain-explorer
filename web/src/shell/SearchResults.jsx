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
import { EmptyState } from '@xchain-wallet/core/ui/EmptyState.jsx';
import {
    ChartCandlestick, Code2, Coins, Files, MapPin, Radio, ReceiptText,
} from 'lucide-react';
import { TokenIcon } from '../actions/TokenIcon.jsx';
import { apiClient } from '../api/client.js';
import { fanout } from '../api/fanout.js';
import { baseOf, btcCoin, CHAIN_LABELS, NETWORK_COINS, networkOf } from '../api/networks.js';
import { amt, int } from '../parts/format.js';
import { HeaderLine } from '../parts/HeaderLine.jsx';
import { PageState } from './PageState.jsx';
import {
    bestMatchTokens, matchingPages, searchMatches, singleMatch, typedSearchReads,
} from './searchPlan.js';
import styles from './searchResults.module.css';

const CHAIN = Object.freeze({
    BTC: ['bitcoin', '#F7931A'], DOGE: ['dogecoin', '#C2A633'], LTC: ['litecoin', '#345D9D'],
});
const SEARCH_RESULT_LIMIT = 25;
const SECTION_META = Object.freeze({
    pages: { label: 'Pages', Icon: Files },
    token: { label: 'Tokens', Icon: Coins, path: 'tokens' },
    market: { label: 'Markets', Icon: ChartCandlestick, path: 'markets' },
    contract: { label: 'Contracts', Icon: Code2, path: 'contracts' },
    broadcast: { label: 'Broadcasts', Icon: Radio, path: 'broadcasts' },
    address: { label: 'Addresses', Icon: MapPin, path: 'addresses' },
    transaction: { label: 'Transactions', Icon: ReceiptText, path: 'history' },
});

function baseCoin(coin) {
    return baseOf(coin) ?? coin.replace(/^[TR]/, '');
}

export function chainDescriptor(coin) {
    const base = baseCoin(coin);
    const [name, color] = CHAIN[base] || ['chain', 'var(--xc-text-muted)'];
    return {
        id: `${name}-${networkOf(coin) || 'mainnet'}`,
        coin: base,
        color,
        displayName: coin,
    };
}

function SearchChainBadge({ coin }) {
    const descriptor = chainDescriptor(coin);
    return (
        <span
            className={styles.chainBadge}
            style={{ '--chain-color': descriptor.color }}
            aria-label={`${coin} chain`}
        >
            <span className={styles.chainDot} aria-hidden="true" />
            {coin}
        </span>
    );
}

export function formatSupply(value) {
    if (value == null || value === '') return amt(value, 2);
    const match = String(value).trim().match(/^([+-]?)(\d+)(?:\.(\d*))?$/);
    if (!match) return String(value);

    const [, sign, whole, fraction = ''] = match;
    const decimal = fraction.padEnd(3, '0');
    let cents = (BigInt(whole) * 100n) + BigInt(decimal.slice(0, 2));
    if (decimal[2] >= '5') cents += 1n;

    const integer = cents / 100n;
    const remainder = cents % 100n;
    const prefix = sign === '-' && cents !== 0n ? '-' : '';
    const grouped = int(integer.toString());
    return remainder === 0n
        ? `${prefix}${grouped}`
        : `${prefix}${grouped}.${remainder.toString().padStart(2, '0')}`;
}

function rowIdentity(match) {
    const { row, type } = match;
    if (type === 'address') return row.address;
    if (type === 'token') return row.tick;
    if (type === 'transaction') return row.hash ?? row.tx_hash;
    return row.action_index;
}

export function matchHref(match) {
    const id = encodeURIComponent(String(rowIdentity(match) ?? ''));
    if (match.type === 'address') return `/${match.coin}/address/${id}`;
    if (match.type === 'token') return `/${match.coin}/token/${id}`;
    if (match.type === 'transaction') return `/${match.coin}/tx/${id}`;
    const page = match.type === 'broadcast' ? 'action' : 'contract';
    return `/${match.coin}/${page}/${id}`;
}

export function pageMatchHref(page, network) {
    if (page.root) return `/${page.path}`;
    return `/${btcCoin(network)}/${page.path}`;
}

async function typedReads(client, plans, query) {
    return Promise.all(plans.map(async ({ coin, type }) => {
        try {
            const data = await client.read(
                'typedSearch',
                { COIN: coin, QUERY: query, TYPE: type },
                { query: { limit: SEARCH_RESULT_LIMIT } },
            );
            return { coin, type, ok: true, data };
        } catch (error) {
            return { coin, type, ok: false, error };
        }
    }));
}

async function safeRead(client, resource, params, options) {
    try {
        return { ok: true, data: await client.read(resource, params, options) };
    } catch (error) {
        return { ok: false, error };
    }
}

async function loadBestMatch(client, matches, query) {
    const exact = bestMatchTokens(matches, query);
    if (exact.length === 0) return null;
    const chains = await Promise.all(exact.map(async (match) => {
        const params = { COIN: match.coin, QUERY: match.row.tick };
        const [token, holders, markets] = await Promise.all([
            safeRead(client, 'token', params),
            safeRead(client, 'tokenHolders', params, { query: { limit: 1 } }),
            safeRead(client, 'tokenMarkets', { COIN: match.coin, TICK: match.row.tick }),
        ]);
        return { coin: match.coin, match, token, holders, markets };
    }));
    return { tick: exact[0].row.tick, chains };
}

async function loadMatchDetails(client, matches, type, resource, queryFor) {
    const selected = matches.filter((match) => match.type === type).slice(0, SEARCH_RESULT_LIMIT);
    const reads = await Promise.all(selected.map(async (match) => ({
        match,
        read: await safeRead(client, resource, queryFor(match)),
    })));
    return new Map(reads.map(({ match, read }) => [
        `${match.coin}:${rowIdentity(match)}`,
        read.ok ? read.data : null,
    ]));
}

export async function loadSearch({ client, network, query }) {
    const summaries = await fanout(NETWORK_COINS[network] || [], (coin) => (
        client.read('search', { COIN: coin, QUERY: query })
    ));
    const details = await typedReads(client, typedSearchReads(summaries), query);
    const matches = searchMatches(details);
    const [bestMatch, contracts, broadcasts] = await Promise.all([
        loadBestMatch(client, matches, query),
        loadMatchDetails(client, matches, 'contract', 'contract', (match) => ({
            COIN: match.coin,
            QUERY: match.row.contract_address ?? match.row.action_index,
        })),
        loadMatchDetails(client, matches, 'broadcast', 'action', (match) => ({
            COIN: match.coin,
            INDEX: match.row.action_index,
        })),
    ]);
    const failures = [
        ...summaries.filter((result) => !result.ok),
        ...details.filter((result) => !result.ok),
    ].map(({ coin, error }) => ({ coin, error }));
    const errors = [...new Map(failures.map((failure) => [failure.coin, failure])).values()];
    return { matches, bestMatch, contracts, broadcasts, errors };
}

function replaceWith(path) {
    window.history.replaceState(null, '', path);
    window.dispatchEvent(new PopStateEvent('popstate'));
}

function Section({ type, count, coin, children, className = '' }) {
    if (count === 0) return null;
    const { Icon, label, path } = SECTION_META[type];
    return (
        <section className={`${styles.section} ${className}`.trim()} aria-labelledby={`${type}-heading`}>
            <header className={styles.sectionHeader}>
                <span className={styles.sectionIcon}><Icon aria-hidden="true" /></span>
                <h2 id={`${type}-heading`}>{label}</h2>
                <span className={styles.count}>{count}</span>
                {path ? <a className={styles.seeAll} href={`/${coin}/${path}`}>See all</a> : null}
            </header>
            {children}
        </section>
    );
}

function marketPair(market, coin, query) {
    let tick1 = String(market.tick1 ?? '');
    let tick2 = String(market.tick2 ?? '');
    const chainCoin = baseCoin(coin);
    if (tick1.toUpperCase() === chainCoin && tick2.toUpperCase() === query.toUpperCase()) {
        [tick1, tick2] = [tick2, tick1];
    }
    if (tick1.toUpperCase() === chainCoin) tick1 = coin;
    if (tick2.toUpperCase() === chainCoin) tick2 = coin;
    return [tick1, tick2];
}

function bestData(bestMatch) {
    if (!bestMatch) return { chains: [], description: '', markets: [], issuers: [] };
    const chains = bestMatch.chains.map((chain) => ({
        ...chain,
        tokenData: chain.token.ok ? chain.token.data : null,
        holderData: chain.holders.ok ? chain.holders.data : null,
        marketData: chain.markets.ok ? chain.markets.data : null,
    }));
    const description = chains.map(({ tokenData, match }) => (
        tokenData?.info?.description ?? match.row.description
    )).find((value) => value != null && value !== '') ?? '';
    const markets = chains.flatMap((chain) => (
        Array.isArray(chain.marketData?.data)
            ? chain.marketData.data.map((market) => ({ ...market, coin: chain.coin }))
            : []
    ));
    const issuers = chains.flatMap((chain) => (
        chain.tokenData?.info?.owner
            ? [{ coin: chain.coin, address: chain.tokenData.info.owner, tick: bestMatch.tick }]
            : []
    ));
    return { chains, description, markets, issuers };
}

function BestMatch({ bestMatch }) {
    if (!bestMatch) return null;
    const { chains, description, markets } = bestData(bestMatch);
    const holders = chains.reduce((total, chain) => total + Number(chain.holderData?.total ?? 0), 0);
    const firstMarket = markets[0];
    const firstPair = firstMarket ? marketPair(firstMarket, firstMarket.coin, bestMatch.tick) : null;
    return (
        <section className={styles.bestMatch} aria-label="Best match">
            <div className={styles.bestIcon}>
                <TokenIcon coin={chains[0]?.coin} tick={bestMatch.tick} />
            </div>
            <div className={styles.bestContent}>
                <div className={styles.eyebrow}>BEST MATCH · TOKEN</div>
                <div className={styles.bestTitleRow}>
                    <h2>{bestMatch.tick}</h2>
                    {chains.map(({ coin }) => (
                        <SearchChainBadge key={coin} coin={coin} />
                    ))}
                </div>
                {description ? <p className={styles.description}>{description}</p> : null}
                <dl className={styles.stats}>
                    {chains.map(({ coin, tokenData }) => (
                        <div key={coin}>
                            <dt>Supply on {coin}</dt>
                            <dd>{formatSupply(tokenData?.supply?.current)}</dd>
                        </div>
                    ))}
                    <div>
                        <dt>{chains.length > 1 ? 'Holders, both chains' : 'Holders'}</dt>
                        <dd>{int(holders)}</dd>
                    </div>
                    <div><dt>Markets</dt><dd>{int(markets.length)}</dd></div>
                </dl>
            </div>
            <div className={styles.bestActions}>
                {chains.map(({ coin }) => (
                    <a
                        key={coin}
                        href={`/${coin}/token/${encodeURIComponent(bestMatch.tick)}`}
                        aria-label={`Token ${bestMatch.tick}, Open on ${coin} →`}
                    >
                        Open on {coin} →
                    </a>
                ))}
                {firstPair ? (
                    <a href={`/${firstMarket.coin}/market/${firstPair.map(encodeURIComponent).join('/')}`}>
                        Markets
                    </a>
                ) : null}
            </div>
        </section>
    );
}

function PagesSection({ network, pages }) {
    return (
        <Section type="pages" count={pages.length} coin={btcCoin(network)}>
            <ul className={styles.rows} aria-label="Page results">
                {pages.map((page) => (
                    <li key={`${page.group}:${page.path}`}>
                        <page.icon aria-hidden="true" width="20" height="20" />
                        <a href={pageMatchHref(page, network)}>
                            <strong>{page.label}</strong>
                            <span>{page.menu}, {page.group}</span>
                        </a>
                    </li>
                ))}
            </ul>
        </Section>
    );
}

function MarketsSection({ bestMatch, markets }) {
    return (
        <Section type="market" count={markets.length} coin={markets[0]?.coin}>
            <div className={styles.marketGrid}>
                {markets.map((market, index) => {
                    const pair = marketPair(market, market.coin, bestMatch.tick);
                    const noTrades = Number(market.tick1_price) === 0 && Number(market.tick2_price) === 0;
                    const lastPrice = Number(market.tick1_price) !== 0
                        ? market.tick1_price
                        : market.tick2_price;
                    return (
                        <article className={styles.marketTile} key={`${market.coin}:${market.id ?? 'market'}:${index}`}>
                            <div className={styles.rowTitle}>
                                <a href={`/${market.coin}/market/${pair.map(encodeURIComponent).join('/')}`}>
                                    {pair.join(' / ')}
                                </a>
                                <SearchChainBadge coin={market.coin} />
                            </div>
                            <div className={styles.muted}>
                                {noTrades ? 'No trades yet' : `Last price ${lastPrice}`} · open order book
                            </div>
                        </article>
                    );
                })}
            </div>
        </Section>
    );
}

function ContractRows({ matches, details }) {
    return (
        <ul className={styles.rows}>
            {matches.map((match) => {
                const detail = details.get(`${match.coin}:${rowIdentity(match)}`);
                const block = detail?.block_index ?? match.row.block_index;
                return (
                    <li key={`${match.coin}:${rowIdentity(match)}`}>
                        <div className={styles.rowTitle}>
                            <a href={matchHref(match)}>{match.row.meta_name || 'Unnamed contract'}</a>
                            <span>#{match.row.action_index}</span>
                            {match.row.meta_version ? <span>v{String(match.row.meta_version).replace(/^v/i, '')}</span> : null}
                            <SearchChainBadge coin={match.coin} />
                        </div>
                        <div className={styles.contractLine}>
                            <span className={styles.muted}>{match.row.snippet}</span>
                            {block != null ? <span>Deployed at block {int(block)}</span> : null}
                        </div>
                    </li>
                );
            })}
        </ul>
    );
}

function shortAddress(address) {
    const value = String(address ?? '');
    return value.length <= 15 ? value : `${value.slice(0, 8)}…${value.slice(-6)}`;
}

function BroadcastRows({ matches, details }) {
    return (
        <ul className={styles.rows}>
            {matches.map((match) => {
                const detail = details.get(`${match.coin}:${rowIdentity(match)}`);
                const source = detail?.source ?? match.row.source;
                const block = detail?.block_index ?? match.row.block_index;
                return (
                    <li key={`${match.coin}:${rowIdentity(match)}`}>
                        <div className={styles.rowTitle}>
                            <a href={matchHref(match)}>“{match.row.message || match.row.memo}”</a>
                            <SearchChainBadge coin={match.coin} />
                        </div>
                        <div className={styles.muted}>
                            Broadcast #{match.row.action_index} from {shortAddress(source)}
                        </div>
                        <div>Block {int(block)} · {match.row.status}</div>
                    </li>
                );
            })}
        </ul>
    );
}

function AddressRows({ matches, issuers }) {
    const rows = [
        ...matches.map((match) => ({ ...match, address: match.row.address })),
        ...issuers.map((issuer) => ({ type: 'issuer', ...issuer })),
    ];
    return (
        <ul className={styles.rows}>
            {rows.map((row, index) => (
                <li key={`${row.coin}:${row.address}:${index}`}>
                    <div className={styles.rowTitle}>
                        <a href={`/${row.coin}/address/${encodeURIComponent(row.address)}`} title={row.address}>
                            {shortAddress(row.address)}
                        </a>
                        <SearchChainBadge coin={row.coin} />
                    </div>
                    <div className={styles.muted}>
                        {row.type === 'issuer'
                            ? `Issued ${row.tick} on ${row.coin}`
                            : `Address match on ${row.coin}`}
                    </div>
                    {row.type === 'issuer' ? <div>Token issuer</div> : null}
                </li>
            ))}
        </ul>
    );
}

function SimpleRows({ matches }) {
    return (
        <ul className={styles.rows}>
            {matches.map((match, index) => (
                <li key={`${match.coin}:${rowIdentity(match)}:${index}`}>
                    <div className={styles.rowTitle}>
                        {match.type === 'token' ? <TokenIcon coin={match.coin} tick={match.row.tick} /> : null}
                        <a href={matchHref(match)}>{rowIdentity(match)}</a>
                        <SearchChainBadge coin={match.coin} />
                    </div>
                    {match.row.description ? <div className={styles.muted}>{match.row.description}</div> : null}
                    {match.row.supply != null ? <div>Supply {formatSupply(match.row.supply)}</div> : null}
                    {match.row.holders != null ? <div>Holders {int(match.row.holders)}</div> : null}
                </li>
            ))}
        </ul>
    );
}

function chainSummary(matches, network) {
    const coins = [...new Set(matches.map(({ coin }) => coin))];
    const names = (coins.length ? coins : NETWORK_COINS[network] || [])
        .map((coin) => CHAIN_LABELS[baseCoin(coin)])
        .filter(Boolean);
    if (names.length < 2) return names[0] ?? network;
    if (names.length === 2) return names.join(' and ');
    return `${names.slice(0, -1).join(', ')} and ${names.at(-1)}`;
}

export function SearchResults({ network, query, client = apiClient, navigate = replaceWith }) {
    const [state, setState] = useState({
        loading: true,
        matches: [],
        bestMatch: null,
        contracts: new Map(),
        broadcasts: new Map(),
        errors: [],
        error: null,
    });
    const pages = matchingPages(query);

    useEffect(() => {
        let active = true;
        setState((current) => ({ ...current, loading: true, error: null }));
        loadSearch({ client, network, query }).then(
            (result) => { if (active) setState({ loading: false, error: null, ...result }); },
            (error) => { if (active) setState((current) => ({ ...current, loading: false, error })); },
        );
        return () => { active = false; };
    }, [client, network, query]);

    useEffect(() => {
        const only = singleMatch(state.matches);
        if (!state.loading && pages.length === 0 && only) navigate(matchHref(only));
    }, [navigate, pages.length, state.loading, state.matches]);

    const byType = (type) => state.matches.filter((match) => match.type === type);
    const tokenMatches = byType('token').filter((match) => (
        String(match.row.tick).toLocaleLowerCase() !== String(query).toLocaleLowerCase()
    ));
    const contractMatches = byType('contract');
    const broadcastMatches = byType('broadcast');
    const addressMatches = byType('address');
    const transactionMatches = byType('transaction');
    const best = bestData(state.bestMatch);
    const resultCount = pages.length + state.matches.length + best.markets.length + best.issuers.length;
    const listCoin = state.matches[0]?.coin ?? btcCoin(network);

    return (
        <main className={styles.main}>
            <PageState loading={state.loading} error={state.error} errors={state.errors}>
                <HeaderLine
                    title={`Results for “${query}”`}
                    subtitle={`${resultCount} ${resultCount === 1 ? 'result' : 'results'} on ${network} across ${chainSummary(state.matches, network)}`}
                />
                <BestMatch bestMatch={state.bestMatch} />
                <div className={styles.topSections}>
                    <PagesSection network={network} pages={pages} />
                    <Section type="token" count={tokenMatches.length} coin={listCoin}>
                        <SimpleRows matches={tokenMatches} />
                    </Section>
                    <MarketsSection bestMatch={state.bestMatch} markets={best.markets} />
                </div>
                <div className={styles.sectionLayout}>
                    <div className={styles.primarySections}>
                        <Section type="contract" count={contractMatches.length} coin={contractMatches[0]?.coin ?? listCoin}>
                            <ContractRows matches={contractMatches} details={state.contracts} />
                        </Section>
                        <Section type="transaction" count={transactionMatches.length} coin={listCoin}>
                            <SimpleRows matches={transactionMatches} />
                        </Section>
                    </div>
                    <aside className={styles.secondarySections}>
                        <Section type="broadcast" count={broadcastMatches.length} coin={broadcastMatches[0]?.coin ?? listCoin}>
                            <BroadcastRows matches={broadcastMatches} details={state.broadcasts} />
                        </Section>
                        <Section
                            type="address"
                            count={addressMatches.length + best.issuers.length}
                            coin={addressMatches[0]?.coin ?? best.issuers[0]?.coin ?? listCoin}
                        >
                            <AddressRows matches={addressMatches} issuers={best.issuers} />
                        </Section>
                    </aside>
                </div>
                {resultCount === 0 ? (
                    <EmptyState
                        title="No results"
                        body="Try another address, token, transaction, contract or broadcast."
                    />
                ) : null}
            </PageState>
        </main>
    );
}
