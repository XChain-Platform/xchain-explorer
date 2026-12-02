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
import { ChainBadge } from '@xchain-wallet/core/ui/ChainBadge.jsx';
import { EmptyState } from '@xchain-wallet/core/ui/EmptyState.jsx';
import { apiClient } from '../api/client.js';
import { fanout } from '../api/fanout.js';
import { btcCoin, NETWORK_COINS, networkOf } from '../api/networks.js';
import { PageState } from './PageState.jsx';
import {
    matchingPages, searchMatches, singleMatch, typedSearchReads,
} from './searchPlan.js';
import styles from './shell.module.css';

const CHAIN = Object.freeze({
    BTC: ['bitcoin', '#F7931A'], DOGE: ['dogecoin', '#C2A633'], LTC: ['litecoin', '#345D9D'],
});

const TYPE_LABELS = Object.freeze({
    address: 'Address', broadcast: 'Broadcast', contract: 'Contract',
    token: 'Token', transaction: 'Transaction',
});

function baseCoin(coin) {
    return coin.replace(/^[TR]/, '');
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

function rowIdentity(match) {
    const { row, type } = match;
    if (type === 'address') return row.address;
    if (type === 'token') return row.tick;
    if (type === 'transaction') return row.hash ?? row.tx_hash;
    return row.action_index;
}

export function matchHref(match, legacyBase = '') {
    const id = encodeURIComponent(String(rowIdentity(match) ?? ''));
    if (match.type === 'address') return `/${match.coin}/address/${id}`;
    if (match.type === 'token') return `/${match.coin}/token/${id}`;
    if (match.type === 'transaction') return `/${match.coin}/tx/${id}`;
    const page = match.type === 'broadcast' ? 'action' : 'contract';
    return `${legacyBase.replace(/\/$/, '')}/${match.coin}/${page}/${id}`;
}

export function pageMatchHref(page, network, legacyBase = '') {
    const base = legacyBase.replace(/\/$/, '');
    if (page.root) return `${base}/${page.path}`;
    return `${base}/${btcCoin(network)}/${page.path}`;
}

function resultText({ row, type }) {
    if (type === 'address') return row.address;
    if (type === 'token') return row.tick;
    if (type === 'transaction') return row.hash ?? row.tx_hash;
    if (type === 'broadcast') return row.message || row.memo || `Action ${row.action_index}`;
    return row.meta_name || row.contract_address || `Contract ${row.action_index}`;
}

async function typedReads(client, plans, query) {
    return Promise.all(plans.map(async ({ coin, type }) => {
        try {
            const data = await client.read(
                'typedSearch',
                { COIN: coin, QUERY: query, TYPE: type },
                { query: { limit: 25 } },
            );
            return { coin, type, ok: true, data };
        } catch (error) {
            return { coin, type, ok: false, error };
        }
    }));
}

export async function loadSearch({ client, network, query }) {
    const summaries = await fanout(NETWORK_COINS[network] || [], (coin) => (
        client.read('search', { COIN: coin, QUERY: query })
    ));
    const details = await typedReads(client, typedSearchReads(summaries), query);
    const failures = [
        ...summaries.filter((result) => !result.ok),
        ...details.filter((result) => !result.ok),
    ].map(({ coin, error }) => ({ coin, error }));
    const errors = [...new Map(failures.map((failure) => [failure.coin, failure])).values()];
    return { matches: searchMatches(details), errors };
}

function replaceWith(path) {
    window.history.replaceState(null, '', path);
    window.dispatchEvent(new PopStateEvent('popstate'));
}

export function SearchResults({
    network,
    query,
    client = apiClient,
    legacyBase = '',
    navigate = replaceWith,
}) {
    const [state, setState] = useState({ loading: true, matches: [], errors: [], error: null });
    const pages = matchingPages(query);

    useEffect(() => {
        let active = true;
        setState({ loading: true, matches: [], errors: [], error: null });
        loadSearch({ client, network, query }).then(
            (result) => { if (active) setState({ loading: false, error: null, ...result }); },
            (error) => { if (active) setState({ loading: false, matches: [], errors: [], error }); },
        );
        return () => { active = false; };
    }, [client, network, query]);

    useEffect(() => {
        const only = singleMatch(state.matches);
        if (!state.loading && pages.length === 0 && only) navigate(matchHref(only, legacyBase));
    }, [legacyBase, navigate, pages.length, state.loading, state.matches]);

    return (
        <main className={styles.main}>
            <PageState
                loading={state.loading}
                error={state.error}
                errors={state.errors}
            >
                <h1 className={styles.pageTitle}>Search results for “{query}”</h1>
                {pages.length > 0 && (
                    <section aria-labelledby="page-results-heading">
                        <h2 id="page-results-heading">Pages</h2>
                        <ul className={styles.results} aria-label="Page results">
                            {pages.map((page) => {
                                const Icon = page.icon;
                                return (
                                    <li key={`${page.group}:${page.path}`}>
                                        <Icon aria-hidden="true" width="20" height="20" />
                                        <a href={pageMatchHref(page, network, legacyBase)}>
                                            <span className={styles.resultType}>
                                                {page.menu}, {page.group}
                                            </span>
                                            <strong>{page.label}</strong>
                                        </a>
                                    </li>
                                );
                            })}
                        </ul>
                    </section>
                )}
                {pages.length === 0 && state.matches.length === 0 ? (
                    <EmptyState
                        title="No results"
                        body="Try another address, token, transaction, contract or broadcast."
                    />
                ) : state.matches.length > 0 && (
                    <ul className={styles.results} aria-label="Search results">
                        {state.matches.map((match, index) => (
                            <li key={`${match.coin}:${match.type}:${rowIdentity(match)}:${index}`}>
                                <ChainBadge descriptor={chainDescriptor(match.coin)} showName />
                                <a href={matchHref(match, legacyBase)}>
                                    <span className={styles.resultType}>{TYPE_LABELS[match.type]}</span>
                                    <strong>{resultText(match)}</strong>
                                </a>
                            </li>
                        ))}
                    </ul>
                )}
            </PageState>
        </main>
    );
}
