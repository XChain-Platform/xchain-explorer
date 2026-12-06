// Copyright © 2025–2026 Dankest, LLC
// Based on XChain Platform by Dankest, LLC – https://dankest.llc
//
// SPDX-License-Identifier: AGPL-3.0-or-later
//
// This file is part of XChain Platform. Licensed under the GNU Affero
// General Public License v3.0 or later; see LICENSE.md. A commercial
// license (without AGPL source-disclosure terms) is available -
// contact legal@dankest.llc.

import { NETWORK_COINS } from '../../api/networks.js';
import { Card } from '../../parts/Card.jsx';
import { ChainPills } from '../../parts/landing/ChainPills.jsx';
import { TokenLeaderboards } from './TokenLeaderboards.jsx';
import { loadTokenStats } from './loadTokenStats.js';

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

function CountingLeaderboards({ data, unavailable = false }) {
    const counting = new Set(data?.counting ?? []);
    const boards = data?.boards ?? {};

    return (
        <div
            aria-label="Token leaderboards"
            style={{ display: 'flex', flexDirection: 'column', gap: 'var(--xc-space-2)' }}
        >
            {COUNTING_BOARDS.map(([id, title, source]) => {
                const isCounting = unavailable
                    || statsUnavailable(data)
                    || boards[id] === null
                    || counting.has(id)
                    || counting.has(source);
                if (!isCounting) return null;
                return (
                    <Card key={id}>
                        <section aria-label={title}>
                            <h2>{title}</h2>
                            <p>Still counting</p>
                        </section>
                    </Card>
                );
            })}
        </div>
    );
}

export function TokensActions({ data, network, coin, coins = [] }) {
    return (
        <ChainPills
            network={network}
            coin={coin ?? (coins.length === 1 ? coins[0] : null)}
            counts={data?.counts ?? {}}
            path="tokens"
        />
    );
}

export function TokensBody({ data, error }) {
    const hasCounting = error
        || statsUnavailable(data)
        || Object.values(data?.boards ?? {}).some((board) => board === null)
        || (data?.counting?.length ?? 0) > 0;

    if (hasCounting) return <CountingLeaderboards data={data} unavailable={Boolean(error)} />;
    return <TokenLeaderboards data={data} />;
}

function listSub({ coin, coins = [], data }) {
    const networkView = coin === null && coins.length > 1;
    const suffix = networkView
        ? 'newest first, every chain merged; the chain filter above narrows it'
        : 'newest first';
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
    Actions: TokensActions,
    Body: TokensBody,
    listTitle: 'All tokens',
    listSub,
});
