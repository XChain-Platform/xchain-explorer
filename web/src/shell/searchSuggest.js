// Copyright © 2025–2026 Dankest, LLC
// Based on XChain Platform by Dankest, LLC – https://dankest.llc
//
// SPDX-License-Identifier: AGPL-3.0-or-later
//
// This file is part of XChain Platform. Licensed under the GNU Affero
// General Public License v3.0 or later; see LICENSE.md. A commercial
// license (without AGPL source-disclosure terms) is available -
// contact legal@dankest.llc.

import { scoreText } from '@xchain-wallet/core/shared/commandPalette/fuzzyMatch.js';
import { btcCoin } from '../api/networks.js';
import { SEARCH_PAGES } from './searchPlan.js';

const ADDRESS = /^(?:[123456789ABCDEFGHJKLMNPQRSTUVWXYZabcdefghijkmnopqrstuvwxyz]{26,62}|(?:bc1|tb1|bcrt1|ltc1|tltc1)[ac-hj-np-z02-9]{8,87})$/i;
const TRANSACTION_HASH = /^[0-9a-f]{64}$/i;
const BLOCK_NUMBER = /^\d+$/;

function pageScore(query, page) {
    const label = scoreText(query, page.label);
    const group = scoreText(query, page.group || '') * 0.5;
    const menu = scoreText(query, page.menu || '') * 0.25;
    return Math.max(label, group, menu);
}

export function isDirectSearchQuery(value) {
    const query = String(value ?? '').trim();
    return ADDRESS.test(query) || TRANSACTION_HASH.test(query) || BLOCK_NUMBER.test(query);
}

export function suggestedPages(value, limit = 6) {
    const query = String(value ?? '').trim().toLowerCase();
    if (query.length < 2 || isDirectSearchQuery(query)) return [];

    return SEARCH_PAGES
        .map((page, order) => ({ page, order, score: pageScore(query, page) }))
        .filter(({ score }) => score > 0)
        .sort((left, right) => (right.score - left.score) || (left.order - right.order))
        .slice(0, limit)
        .map(({ page }) => page);
}

export function tokenSuggestions(reads, limit = 5) {
    const rows = [];
    const seen = new Set();

    for (const read of reads || []) {
        const data = Array.isArray(read?.data?.data) ? read.data.data : [];
        for (const token of data) {
            const tick = String(token?.tick ?? '').trim();
            const key = `${read.coin}:${tick}`;
            if (!tick || seen.has(key)) continue;
            seen.add(key);
            rows.push({ coin: read.coin, tick });
            if (rows.length === limit) return rows;
        }
    }

    return rows;
}

export function pageSuggestionHref(page, network) {
    return page.root ? `/${page.path}` : `/${btcCoin(network)}/${page.path}`;
}

export function fullSearchHref(query, network) {
    return `/${network}/search/${encodeURIComponent(String(query ?? '').trim())}`;
}

export function suggestionRows({ pages, tokens, query, network }) {
    const pageRows = pages.map((page) => ({
        id: `page:${page.group}:${page.path}`,
        kind: 'page',
        href: pageSuggestionHref(page, network),
        page,
    }));
    const tokenRows = tokens.map((token) => ({
        id: `token:${token.coin}:${token.tick}`,
        kind: 'token',
        href: `/${token.coin}/token/${encodeURIComponent(token.tick)}`,
        token,
    }));
    return [
        ...pageRows,
        ...tokenRows,
        {
            id: 'full-search',
            kind: 'search',
            href: fullSearchHref(query, network),
            query: String(query ?? '').trim(),
        },
    ];
}
