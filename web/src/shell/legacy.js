// Copyright © 2025–2026 Dankest, LLC
// Based on XChain Platform by Dankest, LLC – https://dankest.llc
//
// SPDX-License-Identifier: AGPL-3.0-or-later
//
// This file is part of XChain Platform. Licensed under the GNU Affero
// General Public License v3.0 or later; see LICENSE.md. A commercial
// license (without AGPL source-disclosure terms) is available -
// contact legal@dankest.llc.

import { detailConfig } from '../templates/detailRegistry.js';
import { isAddressText } from './addressText.js';
import { listConfig } from '../templates/listRegistry.js';

const NETWORKS = new Set(['mainnet', 'testnet', 'regtest']);
const STATIC_PAGES = new Set(['about', 'api', 'privacy', 'terms']);
const COMPOSED_PAGES = new Set(['governance', 'mempool']);
const IDENTIFIED_PAGES = new Set(['token', 'address', 'tx', 'action', 'shop']);

function selectedNetwork(ctx) {
    return NETWORKS.has(ctx.rememberedNetwork)
        ? ctx.rememberedNetwork
        : ctx.defaultNetwork;
}

function searchRedirect(search, network) {
    const params = new URLSearchParams(search);
    const query = [params.get('q'), params.get('query')]
        .find((value) => value?.trim().length > 0)
        ?.trim();

    return {
        kind: 'redirect',
        to: query ? `/${network}/search/${encodeURIComponent(query)}` : `/${network}`,
    };
}

function decoded(value) {
    try {
        return decodeURIComponent(value);
    } catch {
        return null;
    }
}

function anchorRowsRoute(parts, coin, network) {
    if (parts.length !== 4) return { kind: 'notfound' };
    const anchorNetwork = decoded(parts[2]);
    const rowRoot = decoded(parts[3]);
    if (!NETWORKS.has(anchorNetwork) || !/^[0-9a-f]{64}$/i.test(rowRoot ?? '')) {
        return { kind: 'notfound' };
    }
    return {
        kind: 'page', page: 'anchorRows', coin, network, anchorNetwork, rowRoot,
    };
}

export function resolveLocation({ pathname, search }, ctx) {
    const routePath = pathname.length > 1 ? pathname.replace(/\/$/, '') : pathname;

    if (routePath === '/styleguide') {
        return { kind: 'page', page: 'styleguide' };
    }

    const staticPath = routePath.slice(1);
    if (STATIC_PAGES.has(staticPath)) {
        return { kind: 'page', page: 'static', staticPath };
    }

    if (routePath === '/search') {
        return searchRedirect(search, selectedNetwork(ctx));
    }

    if (routePath === '/') {
        return { kind: 'redirect', to: `/${selectedNetwork(ctx)}` };
    }

    if (routePath === '/mempool') {
        return { kind: 'redirect', to: `/${selectedNetwork(ctx)}/mempool` };
    }

    const parts = routePath.split('/').slice(1);

    if (parts.length === 2 && NETWORKS.has(parts[0]) && parts[1] === 'mempool') {
        return { kind: 'page', page: 'composed', network: parts[0], path: 'mempool' };
    }

    if (parts.length === 1 && NETWORKS.has(parts[0])) {
        return { kind: 'page', page: 'home', network: parts[0] };
    }

    if (parts.length === 3 && NETWORKS.has(parts[0]) && parts[1] === 'search') {
        try {
            return {
                kind: 'page',
                page: 'search',
                network: parts[0],
                query: decodeURIComponent(parts[2]),
            };
        } catch {
            return { kind: 'notfound' };
        }
    }

    const coin = parts[0];
    const network = coin ? ctx.coinNetwork(coin) : null;

    if (network !== null && parts.length === 2 && parts[1] === 'search') {
        return searchRedirect(search, network);
    }

    if (network !== null && parts.length === 1) {
        return { kind: 'redirect', to: `/${network}` };
    }

    if (network !== null && parts.length === 2 && parts[1] === 'terms') {
        return {
            kind: 'page',
            page: 'static',
            staticPath: 'terms',
            coin,
            network,
        };
    }

    if (network !== null && parts[1] === 'anchor_rows') {
        return anchorRowsRoute(parts, coin, network);
    }

    if (network !== null && parts.length === 2 && COMPOSED_PAGES.has(parts[1])) {
        return {
            kind: 'page',
            page: 'composed',
            coin,
            network,
            path: parts[1],
        };
    }

    if (network !== null && parts.length === 3 && parts[1] === 'transaction') {
        return { kind: 'redirect', to: `/${coin}/tx/${parts[2]}` };
    }

    const registeredList = ctx.listConfig ?? listConfig;
    if (network !== null && parts.length === 2 && registeredList(parts[1])) {
        return {
            kind: 'page',
            page: 'list',
            coin,
            network,
            path: parts[1],
        };
    }

    if (
        network !== null
        && parts.length === 3
        && IDENTIFIED_PAGES.has(parts[1])
    ) {
        return {
            kind: 'page',
            page: parts[1],
            coin,
            network,
            id: parts[2],
        };
    }

    // An address names no single dispenser, so it opens everything for sale there.
    if (network !== null && parts.length === 3 && parts[1] === 'dispenser'
        && isAddressText(parts[2])) {
        return { kind: 'redirect', to: `/${coin}/shop/${parts[2]}` };
    }

    const registeredDetail = ctx.detailConfig ?? detailConfig;
    const detail = network !== null ? registeredDetail(parts[1]) : null;
    const queryParts = parts.slice(2);
    const validDetailLength = parts[1] === 'market'
        ? queryParts.length === 2
        : queryParts.length === 1;
    if (detail && validDetailLength) {
        return {
            kind: 'page',
            page: 'detail',
            coin,
            network,
            type: parts[1],
            query: queryParts.join('/'),
        };
    }

    if (network !== null) {
        return { kind: 'notfound' };
    }

    return { kind: 'notfound' };
}
