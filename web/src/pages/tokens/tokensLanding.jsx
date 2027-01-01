// Copyright © 2025–2026 Dankest, LLC
// Based on XChain Platform by Dankest, LLC – https://dankest.llc
//
// SPDX-License-Identifier: AGPL-3.0-or-later
//
// This file is part of XChain Platform. Licensed under the GNU Affero
// General Public License v3.0 or later; see LICENSE.md. A commercial
// license (without AGPL source-disclosure terms) is available -
// contact legal@dankest.llc.

import { useLayoutEffect, useRef } from 'react';
import { NETWORK_COINS } from '../../api/networks.js';
import { TokenLeaderboards } from './TokenLeaderboards.jsx';
import { loadTokenStats } from './loadTokenStats.js';
import styles from './tokensLanding.module.css';

const COUNTING_BOARDS = Object.freeze([
    ['held', 'Most held tokens', 'top_by_holders'],
    ['new', 'New', 'newest'],
    ['trending', 'Trending', 'top_by_activity'],
    ['dispensed', 'Most dispensed', 'top_by_dispenses'],
    ['supply', 'Largest supply', 'top_by_supply'],
]);

function statsUnavailable(data) {
    return (data?.failed?.length ?? 0) > 0;
}

function leaderboardData(data, unavailable) {
    if (data === null || data === undefined) return null;

    const counting = new Set(data?.counting ?? []);
    const boards = data?.boards ?? {};
    return {
        ...data,
        boards: Object.fromEntries(COUNTING_BOARDS.map(([id, , source]) => [
            id,
            unavailable
                || statsUnavailable(data)
                || boards[id] === null
                || counting.has(id)
                || counting.has(source)
                ? null
                : boards[id],
        ])),
    };
}

export function TokensBody({ data, error }) {
    const rootRef = useRef(null);
    const displayedData = leaderboardData(data, Boolean(error));

    useLayoutEffect(() => {
        rootRef.current?.querySelectorAll('[aria-busy="true"]').forEach((status) => {
            if (status.textContent === 'Loading') status.textContent = 'Still counting';
        });
    }, [displayedData]);

    return (
        <div ref={rootRef} className={styles.body}>
            <TokenLeaderboards data={displayedData} />
        </div>
    );
}

function listSub({ coins = [], data }) {
    const suffix = coins.length > 1 ? 'newest first, every chain' : 'newest first';
    const counts = coins.map((one) => data?.counts?.[one]);
    const hasCount = data !== null
        && data !== undefined
        && data.failed?.length === 0
        && counts.length > 0
        && counts.every((count) => count !== null
            && count !== ''
            && Number.isFinite(Number(count)));

    if (!hasCount) return suffix[0].toUpperCase() + suffix.slice(1);
    const total = counts.reduce((sum, count) => sum + Number(count), 0);
    return `${total.toLocaleString('en-US')} tokens, ${suffix}`;
}

export const tokensLanding = Object.freeze({
    load: ({ client, network, coins }) => {
        try {
            client.url('tokenStats', { COIN: NETWORK_COINS[network]?.[0] });
        } catch {
            return loadTokenStats({
                network,
                coins,
                readOne: () => Promise.reject(new Error('Token stats unavailable')),
            });
        }
        return loadTokenStats({
            network,
            coins,
            readOne: (one) => client.read('tokenStats', { COIN: one }),
        });
    },
    Body: TokensBody,
    listTitle: 'All tokens',
    listSub,
});
