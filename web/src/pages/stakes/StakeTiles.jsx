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
import styles from './stakeTiles.module.css';

const WINDOW = 'all time';
const {
    CircleCheck, Layers, LockOpen, Users,
} = Lucide;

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

function StakeTiles({ data, network }) {
    const loading = data === null;
    const coins = NETWORK_COINS[network] || [];
    const hasValidFigure = !loading && data.validRows !== null;
    const hasStakerFigure = !loading && data.stakers !== null;
    const hasUnstakeFigure = !loading && data.unstakes !== null;
    const chainLines = loading ? [] : coins.map((coin) => ({
        coin,
        value: int(data.byChain[coin]),
        note: null,
    }));

    return (
        <section className={styles.tiles} aria-label="Stake statistics">
            <ChainStatTile
                icon={Layers}
                label="Stake actions by chain"
                lines={chainLines}
                window={WINDOW}
                loading={loading}
            />
            <ChainStatTile
                icon={CircleCheck}
                label="Valid stakes"
                value={loading ? null : int(data.validRows)}
                unit={hasValidFigure ? `of ${int(data.stakeRows)} rows` : null}
                description={hasValidFigure ? validDescription(data.deactivatedRows) : null}
                window={WINDOW}
                loading={loading}
            />
            <ChainStatTile
                icon={Users}
                label="Distinct stakers"
                value={loading ? null : int(data.stakers)}
                unit={hasStakerFigure ? 'sources' : null}
                description={hasStakerFigure ? stakerDescription(data.stakerCoins) : null}
                window={WINDOW}
                loading={loading}
            />
            <ChainStatTile
                icon={LockOpen}
                label="Unstake actions"
                value={loading ? null : int(data.unstakes?.rows)}
                unit={hasUnstakeFigure ? 'rows' : null}
                description={hasUnstakeFigure ? unstakeDescription(data.unstakes) : null}
                window={WINDOW}
                loading={loading}
            />
        </section>
    );
}

export { StakeTiles };
