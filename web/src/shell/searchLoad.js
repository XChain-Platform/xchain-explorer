// Copyright © 2025–2026 Dankest, LLC
// Based on XChain Platform by Dankest, LLC – https://dankest.llc
//
// SPDX-License-Identifier: AGPL-3.0-or-later

import { NETWORK_COINS } from '../api/networks.js';
import {
    bestMatchTokens, searchMatches, typedSearchReads,
} from './searchPlan.js';

const SEARCH_RESULT_LIMIT = 25;
const TX_HASH_RE = /^[0-9a-f]{64}$/i;
const NETWORK_TX_STATES = new Set(['indexed', 'confirmed', 'confirmed_indexing', 'unconfirmed']);

export function rowIdentity(match) {
    const { row, type } = match;
    if (type === 'address') return row.address;
    if (type === 'token') return row.tick;
    if (type === 'transaction') return row.hash ?? row.tx_hash;
    return row.action_index;
}

function requestKey(resource, params, options) {
    return JSON.stringify([resource, params ?? null, options ?? null]);
}

export function dedupedReader(client) {
    const pending = new Map();
    return (resource, params, options) => {
        const key = requestKey(resource, params, options);
        if (!pending.has(key)) {
            pending.set(key, Promise.resolve().then(() => client.read(resource, params, options)));
        }
        return pending.get(key);
    };
}

async function safeRead(read, resource, params, options) {
    try {
        return { ok: true, data: await read(resource, params, options) };
    } catch (error) {
        return { ok: false, error };
    }
}

async function safeSummaryRead(read, resource, params, query = {}) {
    const first = await safeRead(read, resource, params, { query: { ...query, view: 'summary' } });
    if (first.ok || (first.error?.status !== 400 && first.error?.status !== 404)) return first;
    return safeRead(read, resource, params, Object.keys(query).length ? { query } : undefined);
}

async function loadTokenMatch(read, match) {
    const params = { COIN: match.coin, QUERY: match.row.tick };
    const [token, holders, markets] = await Promise.all([
        safeRead(read, 'token', params),
        safeRead(read, 'tokenHolders', params, { query: { limit: 1 } }),
        safeRead(read, 'tokenMarkets', { COIN: match.coin, TICK: match.row.tick }),
    ]);
    return {
        coin: match.coin,
        match,
        token,
        holders,
        markets,
    };
}

async function loadMatchDetail(read, match) {
    if (match.row.action_index === null
        || match.row.action_index === undefined
        || match.row.action_index === '') {
        return { match, result: { ok: false } };
    }
    if (match.type === 'contract') {
        const result = await safeRead(read, 'contract', {
            COIN: match.coin,
            QUERY: match.row.action_index,
        });
        return { match, result };
    }
    if (match.type === 'broadcast') {
        const result = await safeSummaryRead(read, 'action', {
            COIN: match.coin,
            INDEX: match.row.action_index,
        });
        return { match, result };
    }
    return null;
}

async function loadTyped(read, coin, type, query) {
    const typed = {
        coin,
        type,
        ...await safeSummaryRead(
            read,
            'typedSearch',
            { COIN: coin, QUERY: query, TYPE: type },
            { limit: SEARCH_RESULT_LIMIT },
        ),
    };
    const matches = searchMatches([typed]);
    const exact = bestMatchTokens(matches, query);
    const bestMatches = await Promise.all(exact.map((match) => loadTokenMatch(read, match)));
    return { typed, matches, bestMatches };
}

async function loadCoin(read, coin, query) {
    const summary = {
        coin,
        ...await safeSummaryRead(read, 'search', { COIN: coin, QUERY: query }),
    };
    const plans = typedSearchReads([summary]);
    const typed = plans.map((plan) => ({
        ...plan,
        result: loadTyped(read, plan.coin, plan.type, query),
    }));
    return { summary, typed };
}

async function loadDetailMap(read, plans, type) {
    const typed = await Promise.all(plans
        .filter((plan) => plan.type === type)
        .map((plan) => plan.result));
    const selected = typed
        .flatMap(({ matches }) => matches)
        .slice(0, SEARCH_RESULT_LIMIT);
    const details = await Promise.all(selected.map((match) => loadMatchDetail(read, match)));
    return new Map(details
        .map(({ match, result }) => [
            `${match.coin}:${rowIdentity(match)}`,
            result.ok ? result.data : null,
        ]));
}

async function networkTransactionMatches(read, network, query, matches) {
    if (!TX_HASH_RE.test(String(query)) || matches.some(({ type }) => type === 'transaction')) {
        return [];
    }
    const states = await Promise.all((NETWORK_COINS[network] || []).map(async (coin) => ({
        coin,
        result: await safeRead(read, 'txState', { COIN: coin, HASH: query }, {
            query: { view: 'summary', limit: 1 },
        }),
    })));
    return states
        .filter(({ result }) => result.ok && NETWORK_TX_STATES.has(result.data?.state))
        .map(({ coin }) => ({ coin, type: 'transaction', row: { hash: query } }));
}

export async function loadSearch({ client, network, query }) {
    const read = dedupedReader(client);
    const results = await Promise.all((NETWORK_COINS[network] || []).map((coin) => (
        loadCoin(read, coin, query)
    )));
    const plans = results.flatMap(({ typed }) => typed);
    const [typed, contracts, broadcasts] = await Promise.all([
        Promise.all(plans.map((plan) => plan.result)),
        loadDetailMap(read, plans, 'contract'),
        loadDetailMap(read, plans, 'broadcast'),
    ]);
    const details = typed.map(({ typed: result }) => result);
    const matches = typed.flatMap((result) => result.matches);
    matches.push(...await networkTransactionMatches(read, network, query, matches));
    const chains = typed.flatMap(({ bestMatches }) => bestMatches);
    const failures = [
        ...results.map(({ summary }) => summary).filter((result) => !result.ok),
        ...details.filter((result) => !result.ok),
    ].map(({ coin, error }) => ({ coin, error }));
    const errors = [...new Map(failures.map((failure) => [failure.coin, failure])).values()];
    return {
        matches,
        bestMatch: chains.length === 0 ? null : { tick: chains[0].match.row.tick, chains },
        contracts,
        broadcasts,
        errors,
    };
}
