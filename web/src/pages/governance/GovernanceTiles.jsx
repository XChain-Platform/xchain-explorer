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
import { int } from '../../parts/format.js';
import { ChainSplit } from '../../parts/landing/ChainSplit.jsx';
import { ChainStatTile } from '../../parts/landing/ChainStatTile.jsx';
import {
    chainItems,
    chainName,
    governanceSectionCounting,
    proposalsUnit,
} from './governanceStats.js';
import styles from './governanceTiles.module.css';

export function GovernanceTiles({ data, loading, coin, network, proposals }) {
    const polls = data?.stats?.polls;
    const ballots = data?.stats?.ballots;
    const pollsCounting = data !== null && (
        governanceSectionCounting(data?.stats, 'polls')
        || polls?.open == null
        || polls?.total == null
    );
    const ballotsCounting = data !== null && (
        governanceSectionCounting(data?.stats, 'ballots')
        || ballots?.total == null
        || ballots?.last_7d == null
    );
    const proposalsFailed = Boolean(proposals?.error);
    const proposalsTotal = proposals?.total;

    return (
        <div className={styles.grid}>
            <ChainStatTile
                icon={Lucide.Layers3}
                label="Token polls by chain"
                description={`This page is ${chainName(coin)}; polls exist per chain only.`}
                window="all time"
                loading={loading}
            >
                <ChainSplit
                    items={chainItems(coin, data?.chains)}
                    names
                    pill
                    label="Token polls by chain"
                />
            </ChainStatTile>
            <ChainStatTile
                icon={Lucide.Clock}
                label="Open polls"
                value={pollsCounting ? 'Still counting' : (polls == null ? null : int(polls.open))}
                unit={pollsCounting || polls == null ? null : `of ${int(polls.total)}`}
                description={pollsCounting
                    ? 'Polls on this chain are still being counted.'
                    : null}
                window="now"
                loading={loading}
            />
            <ChainStatTile
                icon={Lucide.Vote}
                label="Ballots cast"
                value={ballotsCounting
                    ? 'Still counting'
                    : (ballots == null ? null : int(ballots.total))}
                unit={ballotsCounting || ballots == null
                    ? null
                    : `${int(ballots.last_7d)} in 7 days`}
                description={ballotsCounting
                    ? 'Ballots on this chain are still being counted.'
                    : null}
                window="all time"
                loading={loading}
            />
            <ChainStatTile
                icon={Lucide.SlidersHorizontal}
                label="Proposals"
                value={proposalsFailed || proposalsTotal == null ? null : int(proposalsTotal)}
                unit={proposalsFailed ? null : proposalsUnit(proposalsTotal, network)}
                description={proposalsFailed ? 'Proposals could not be loaded.' : null}
                window="all time"
                loading={proposals?.loading ?? false}
            />
        </div>
    );
}
