// Copyright © 2025–2026 Dankest, LLC
// Based on XChain Platform by Dankest, LLC – https://dankest.llc
//
// SPDX-License-Identifier: AGPL-3.0-or-later
//
// This file is part of XChain Platform. Licensed under the GNU Affero
// General Public License v3.0 or later; see LICENSE.md. A commercial
// license (without AGPL source-disclosure terms) is available -
// contact legal@dankest.llc.

import { ChainBadge } from '@xchain-wallet/core/ui/ChainBadge.jsx';
import { ArrowRightLeft, Eye, Handshake } from 'lucide-react';
import { TokenIcon } from '../../actions/TokenIcon.jsx';
import { baseOf, CHAIN_LABELS } from '../../api/networks.js';
import { fieldText } from '../../links/FieldLink.jsx';
import { bridgeCoin } from '../../lists/bridgeSegments.js';
import { ago, amt, int } from '../../parts/format.js';
import { LandingCard } from '../../parts/landing/LandingCard.jsx';
import partStyles from '../../parts/parts.module.css';
import { chainDescriptor } from '../../shell/SearchResults.jsx';
import styles from './latestMatchCard.module.css';

function MatchLeg({ amount, coin, legCoin, ownership, tick }) {
    const tokenCoin = bridgeCoin(coin, legCoin) ?? coin;
    const value = ownership ? 'ownership of' : amt(amount);

    return (
        <span className={styles.leg}>
            <span>{value}</span>
            {tick != null ? (
                <a
                    className={styles.token}
                    href={`/${tokenCoin}/token/${encodeURIComponent(tick)}`}
                >
                    <TokenIcon coin={tokenCoin} tick={tick} />
                    <span>{tick}</span>
                </a>
            ) : <span>{legCoin}</span>}
        </span>
    );
}

function MatchDetails({ match }) {
    return (
        <div className={styles.match}>
            <div className={styles.flow}>
                <ChainBadge descriptor={chainDescriptor(match.coin)} size="sm" />
                <MatchLeg
                    amount={match.give_amount}
                    coin={match.coin}
                    legCoin={match.give_coin}
                    ownership={match.give_ownership}
                    tick={match.give_tick}
                />
                <span className={styles.exchange}>
                    <ArrowRightLeft size={14} aria-hidden="true" />
                    <span className={styles.visuallyHidden}>for</span>
                </span>
                <MatchLeg
                    amount={match.get_amount}
                    coin={match.coin}
                    legCoin={match.get_coin}
                    ownership={match.get_ownership}
                    tick={match.get_tick}
                />
            </div>
            <dl className={styles.details}>
                <div className={styles.detailRow}>
                    <dt>Offers</dt>
                    <dd>
                        {fieldText('give_action_index', match, match.coin)} and {fieldText('get_action_index', match, match.coin)}
                    </dd>
                </div>
                <div className={styles.detailRow}>
                    <dt>Memo</dt>
                    <dd>{match.memo || 'None'}</dd>
                </div>
                <div className={styles.detailRow}>
                    <dt>Block</dt>
                    <dd>{fieldText('block_index', match, match.coin, int)}</dd>
                </div>
                <div className={styles.detailRow}>
                    <dt>Chain</dt>
                    <dd>{CHAIN_LABELS[baseOf(match.coin)]}</dd>
                </div>
            </dl>
            <div className={styles.action}>
                <a
                    className={partStyles.viewButton}
                    href={`/${match.coin}/action/${encodeURIComponent(match.action_index)}`}
                >
                    <Eye size={14} aria-hidden="true" />
                    <span>View match</span>
                </a>
            </div>
        </div>
    );
}

export function LatestMatchCard({ data }) {
    const match = data?.latest_match ?? null;

    return (
        <LandingCard
            icon={Handshake}
            title="Latest match"
            window={match === null ? null : ago(match.block_time)}
        >
            {data === null ? (
                <p className={styles.state} aria-busy="true">Loading</p>
            ) : match === null ? (
                <p className={styles.state}>No swap has matched yet.</p>
            ) : <MatchDetails match={match} />}
        </LandingCard>
    );
}
