// Copyright © 2025–2026 Dankest, LLC
// Based on XChain Platform by Dankest, LLC – https://dankest.llc
//
// SPDX-License-Identifier: AGPL-3.0-or-later
//
// This file is part of XChain Platform. Licensed under the GNU Affero
// General Public License v3.0 or later; see LICENSE.md. A commercial
// license (without AGPL source-disclosure terms) is available -
// contact legal@dankest.llc.

import * as Lucide from 'lucide-react';
import { baseOf, CHAIN_LABELS, NETWORK_COINS } from '../../api/networks.js';
import { int } from '../../parts/format.js';
import { ChainStatTile } from '../../parts/landing/ChainStatTile.jsx';
import { LandingCard } from '../../parts/landing/LandingCard.jsx';
import { LatestStakeActions } from './LatestStakeActions.jsx';
import { loadStakeStats } from './loadStakeStats.js';
import { StakeMonthsCard } from './StakeMonthsCard.jsx';
import { StakeTiles } from './StakeTiles.jsx';
import styles from './stakesLanding.module.css';

const STATS_ENDPOINT = 'stakingStats';
const COUNTING_SECTIONS = Object.freeze(['stake_rows', 'valid', 'unstakes', 'series']);
const WINDOW = 'all time';
const {
    ChartColumn, CircleCheck, Layers, LockOpen, Users,
} = Lucide;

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

function sectionCounting(data, section, value) {
    return value === null || data.counting?.includes(section);
}

function validDescription(deactivatedRows) {
    if (deactivatedRows === 0) return 'These are the validator set; none have deactivated.';
    if (deactivatedRows === 1) return 'These are the validator set; 1 has since deactivated.';
    return `These are the validator set; ${int(deactivatedRows)} have since deactivated.`;
}

function stakerDescription(stakerCoins) {
    if (stakerCoins.length === 0) return 'No valid stake rows yet.';
    const chains = stakerCoins.map((coin) => CHAIN_LABELS[baseOf(coin)]).join(' and ');
    return `Across the valid rows on ${chains}.`;
}

function unstakeDescription(unstakes) {
    if (unstakes.rows === 0) return 'No unstakes yet.';
    const details = [
        `${int(unstakes.completed)} completed`,
        `${int(unstakes.invalid)} invalid`,
    ];
    if (unstakes.other > 0) details.push(`${int(unstakes.other)} other`);
    details.push(unstakes.cooling === 0
        ? 'none cooling down'
        : `${int(unstakes.cooling)} cooling down`);
    return `${details.join(', ')}.`;
}

function CountingStakeTiles({ data, network }) {
    const coins = NETWORK_COINS[network] || [];
    const lines = coins.map((coin) => ({
        coin,
        value: data.byChain?.[coin] === null ? 'Still counting' : int(data.byChain?.[coin]),
        note: null,
    }));
    const allChainsCounting = lines.length > 0
        && lines.every(({ value }) => value === 'Still counting');
    const validCounting = sectionCounting(data, 'valid', data.validRows);
    const unstakeCounting = sectionCounting(data, 'unstakes', data.unstakes);

    return (
        <section className={styles.tiles} aria-label="Stake statistics">
            <ChainStatTile
                icon={Layers}
                label="Stake actions by chain"
                value={allChainsCounting ? 'Still counting' : null}
                lines={allChainsCounting ? [] : lines}
                window={WINDOW}
            />
            <ChainStatTile
                icon={CircleCheck}
                label="Valid stakes"
                value={validCounting ? 'Still counting' : int(data.validRows)}
                unit={validCounting || data.stakeRows === null
                    ? null
                    : `of ${int(data.stakeRows)} rows`}
                description={validCounting ? null : validDescription(data.deactivatedRows)}
                window={WINDOW}
            />
            <ChainStatTile
                icon={Users}
                label="Distinct stakers"
                value={validCounting ? 'Still counting' : int(data.stakers)}
                unit={validCounting ? null : 'sources'}
                description={validCounting ? null : stakerDescription(data.stakerCoins)}
                window={WINDOW}
            />
            <ChainStatTile
                icon={LockOpen}
                label="Unstake actions"
                value={unstakeCounting ? 'Still counting' : int(data.unstakes.rows)}
                unit={unstakeCounting ? null : 'rows'}
                description={unstakeCounting ? null : unstakeDescription(data.unstakes)}
                window={WINDOW}
            />
        </section>
    );
}

function LandingStakeTiles({ data, network }) {
    if (data === null) return <StakeTiles data={data} network={network} />;
    const hasCountingTile = Object.values(data.byChain || {}).some((value) => value === null)
        || sectionCounting(data, 'valid', data.validRows)
        || sectionCounting(data, 'unstakes', data.unstakes);
    return hasCountingTile
        ? <CountingStakeTiles data={data} network={network} />
        : <StakeTiles data={data} network={network} />;
}

function LandingMonthsCard({ data }) {
    if (data !== null && sectionCounting(data, 'series', data.months)) {
        return (
            <LandingCard icon={ChartColumn} title="Stakes and unstakes by month">
                <p className={styles.stillCounting}>Still counting</p>
            </LandingCard>
        );
    }
    return <StakeMonthsCard months={data?.months ?? null} />;
}

function Body({ data, error, network }) {
    if (error || (data && allSelectedFailed(data, network))) {
        return <p className={styles.unavailable}>Staking figures are unavailable right now.</p>;
    }

    return (
        <div className={styles.body}>
            <LandingStakeTiles data={data} network={network} />
            <div className={styles.cards}>
                <LandingMonthsCard data={data} />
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
