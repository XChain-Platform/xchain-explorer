// Copyright © 2025–2026 Dankest, LLC
// Based on XChain Platform by Dankest, LLC – https://dankest.llc
//
// SPDX-License-Identifier: AGPL-3.0-or-later
//
// This file is part of XChain Platform. Licensed under the GNU Affero
// General Public License v3.0 or later; see LICENSE.md. A commercial
// license (without AGPL source-disclosure terms) is available -
// contact legal@dankest.llc.

import { baseOf, CHAIN_LABELS, NETWORK_COINS } from '../../api/networks.js';
import { LatestStakeActions } from './LatestStakeActions.jsx';
import { loadStakeStats } from './loadStakeStats.js';
import { StakeMonthsCard } from './StakeMonthsCard.jsx';
import { StakeTiles } from './StakeTiles.jsx';
import styles from './stakesLanding.module.css';

const STATS_ENDPOINT = 'stakingStats';
const COUNTING_SECTIONS = Object.freeze(['stake_rows', 'valid', 'unstakes', 'series']);

function countingStats() {
    return {
        stake_rows: null,
        valid: null,
        unstakes: null,
        series: null,
        counting: COUNTING_SECTIONS,
    };
}

function missingEndpoint(error) {
    return error instanceof RangeError && error.message === `Unknown endpoint: ${STATS_ENDPOINT}`;
}

function readStats(client, coin) {
    try {
        return Promise.resolve(client.read(STATS_ENDPOINT, { COIN: coin })).catch((error) => {
            if (missingEndpoint(error)) return countingStats();
            throw error;
        });
    } catch (error) {
        if (missingEndpoint(error)) return countingStats();
        throw error;
    }
}

function load({ client, network, coins }) {
    return loadStakeStats({
        network,
        coins,
        readStats: (coin) => readStats(client, coin),
        readLatest: (name, coin) => client.readCount(name, { COIN: coin }),
    });
}

function Actions() {
    return null;
}

function selectedCoins(data, network) {
    return data?.coins?.length ? data.coins : NETWORK_COINS[network] || [];
}

function allSelectedFailed(data, network) {
    const coins = selectedCoins(data, network);
    return coins.length > 0 && coins.every((coin) => data?.failed?.includes(coin));
}

function countingLabels(data, network) {
    if (!data) return [];
    const labels = [];
    const coins = NETWORK_COINS[network] || [];
    if (coins.some((coin) => data.byChain?.[coin] === null && !data.failed?.includes(coin))) {
        labels.push('Stake actions by chain');
    }
    if (data.validRows === null && !allSelectedFailed(data, network)) {
        labels.push('Valid stakes', 'Distinct stakers');
    }
    if (data.unstakes === null && !allSelectedFailed(data, network)) labels.push('Unstake actions');
    if (data.months === null && !allSelectedFailed(data, network)) {
        labels.push('Stakes and unstakes by month');
    }
    return labels;
}

function Body({ data, error, network }) {
    if (error || (data && allSelectedFailed(data, network))) {
        return <p className={styles.unavailable}>Staking figures are unavailable right now.</p>;
    }

    const pending = countingLabels(data, network);
    return (
        <div className={styles.body}>
            <StakeTiles data={data} network={network} />
            {pending.length > 0 ? (
                <section className={styles.counting} aria-label="Staking figures still counting">
                    {pending.map((label) => (
                        <p key={label}><span>{label}:</span> Still counting</p>
                    ))}
                </section>
            ) : null}
            <div className={styles.cards}>
                <StakeMonthsCard months={data?.months ?? null} />
                <LatestStakeActions
                    stake={data?.latestStake ?? null}
                    unstake={data?.latestUnstake ?? null}
                    loading={data === null}
                />
            </div>
        </div>
    );
}

function listSub({ coin, coins = [], data }) {
    const shown = coin ?? (coins.length === 1 ? coins[0] : null);
    const scope = shown === null
        ? 'on every chain'
        : `on ${CHAIN_LABELS[baseOf(shown)] ?? shown}`;
    const prefix = data
        && Array.isArray(data.failed)
        && data.failed.length === 0
        && typeof data.stakeRows === 'number'
        ? `${data.stakeRows.toLocaleString('en-US')} stake actions`
        : 'Every stake action';
    return `${prefix} ${scope}, newest first`;
}

export const stakesLanding = Object.freeze({
    load,
    Actions,
    Body,
    listTitle: 'All stakes',
    listSub,
});
