// Copyright © 2025–2026 Dankest, LLC
// Based on XChain Platform by Dankest, LLC – https://dankest.llc
//
// SPDX-License-Identifier: AGPL-3.0-or-later
//
// This file is part of XChain Platform. Licensed under the GNU Affero
// General Public License v3.0 or later; see LICENSE.md. A commercial
// license (without AGPL source-disclosure terms) is available -
// contact legal@dankest.llc.

import { History, Vote } from 'lucide-react';

import { countFromResponse } from '../../lists/useTabCounts.js';
import { LandingCard } from '../../parts/landing/LandingCard.jsx';
import { GovernanceTiles } from './GovernanceTiles.jsx';
import { LatestResultCard } from './LatestResultCard.jsx';
import { PollTimelineCard } from './PollTimelineCard.jsx';
import { governanceSectionCounting } from './governanceStats.js';
import styles from './governanceLanding.module.css';

const COUNTING_TILES = Object.freeze([
    ['polls', 'Open polls'],
    ['ballots', 'Ballots cast'],
]);

function CountingCard({ icon, title }) {
    return (
        <LandingCard icon={icon} title={title}>
            <p className={styles.status}>Still counting</p>
        </LandingCard>
    );
}

function dataWithoutCountingFigures(data) {
    if (data === null) return null;
    const stats = data.stats;
    return {
        ...data,
        stats: {
            ...stats,
            polls: governanceSectionCounting(stats, 'polls') ? null : stats.polls,
            ballots: governanceSectionCounting(stats, 'ballots') ? null : stats.ballots,
        },
    };
}

export function GovernanceLanding({ data, error, loading, coin, network, sources }) {
    if (error) return null;

    const proposalSource = sources.governance_proposals;
    const proposalResponse = proposalSource.response;
    const proposals = {
        total: proposalResponse === null ? null : countFromResponse(proposalResponse),
        loading: proposalSource.loading,
        error: proposalSource.error,
    };
    const stats = data?.stats;
    const countingTiles = data === null
        ? []
        : COUNTING_TILES.filter(([section]) => governanceSectionCounting(stats, section));
    const latestCounting = data !== null && governanceSectionCounting(stats, 'latest');
    const tileData = dataWithoutCountingFigures(data);

    return (
        <>
            <GovernanceTiles
                data={tileData}
                loading={loading}
                coin={coin}
                network={network}
                proposals={proposals}
            />
            {countingTiles.length > 0 ? (
                <div className={styles.counting} aria-label="Governance counting status">
                    {countingTiles.map(([section, label]) => (
                        <p className={styles.status} key={section}>
                            <span className={styles.statusLabel}>{label}: </span>
                            <span>Still counting</span>
                        </p>
                    ))}
                </div>
            ) : null}
            {data !== null ? (
                <div className={styles.story}>
                    {latestCounting ? (
                        <CountingCard icon={Vote} title="Latest result" />
                    ) : (
                        <LatestResultCard latest={stats.latest} coin={coin} />
                    )}
                    {latestCounting ? (
                        <CountingCard icon={History} title="How the latest poll played out" />
                    ) : (
                        <PollTimelineCard latest={stats.latest} coin={coin} />
                    )}
                </div>
            ) : null}
        </>
    );
}
