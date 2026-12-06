// Copyright © 2025–2026 Dankest, LLC
// Based on XChain Platform by Dankest, LLC – https://dankest.llc
//
// SPDX-License-Identifier: AGPL-3.0-or-later
//
// This file is part of XChain Platform. Licensed under the GNU Affero
// General Public License v3.0 or later; see LICENSE.md. A commercial
// license (without AGPL source-disclosure terms) is available -
// contact legal@dankest.llc.

import { Check, Vote } from 'lucide-react';
import { TokenIcon } from '../../actions/TokenIcon.jsx';
import { amt, ago } from '../../parts/format.js';
import { LandingCard } from '../../parts/landing/LandingCard.jsx';
import { Tag } from '../../parts/Tag.jsx';
import {
    chainName,
    optionBars,
    resultFacts,
    resultNote,
    voterText,
} from './governanceStats.js';
import styles from './latestResultCard.module.css';

export function LatestResultCard({ latest, coin }) {
    if (latest === null) {
        return (
            <LandingCard icon={Vote} title="Latest result">
                <p className={styles.empty}>No poll has closed on {chainName(coin)} yet.</p>
            </LandingCard>
        );
    }

    const bars = optionBars(latest);
    const finalized = latest.poll_status === 'finalized';
    const winner = finalized ? bars.find((bar) => bar.winner) : null;
    const tokenHref = `/${encodeURIComponent(coin)}/token/${encodeURIComponent(latest.tick)}`;

    return (
        <LandingCard
            icon={Vote}
            title="Latest result"
            window={`opened ${ago(latest.timestamp)}`}
            note={resultNote(latest)}
        >
            <div className={styles.summaryRow}>
                <div className={styles.token}>
                    <TokenIcon coin={coin} tick={latest.tick} />
                    <a className={styles.tokenLink} href={tokenHref}>{latest.tick}</a>
                </div>
                <div className={styles.tags}>
                    {finalized ? <Tag ok>finalized</Tag> : <Tag tone="warning">failed quorum</Tag>}
                    {winner ? (
                        <Tag className={styles.winnerTag}>{winner.label} won</Tag>
                    ) : null}
                </div>
            </div>

            <p className={styles.question}>{latest.question}</p>

            <div className={styles.options}>
                {bars.map((bar) => (
                    <div className={styles.option} key={bar.index}>
                        <div className={styles.optionLine}>
                            <span className={styles.optionLabel}>
                                {bar.label}
                                {bar.winner ? <Check size={14} aria-hidden="true" /> : null}
                            </span>
                            <span className={styles.optionResult}>
                                <strong>{amt(bar.weight)}</strong>
                                <span> weight, {voterText(bar.voters)}</span>
                            </span>
                        </div>
                        <div
                            className={styles.track}
                            role="meter"
                            aria-valuenow={bar.percent}
                            aria-valuemin="0"
                            aria-valuemax="100"
                            aria-label={bar.label}
                        >
                            <span
                                className={`${styles.fill} ${bar.winner ? styles.winnerFill : ''}`}
                                style={{ width: `${bar.percent}%` }}
                            />
                        </div>
                    </div>
                ))}
            </div>

            <dl className={styles.facts}>
                {resultFacts(latest).map(({ label, value }) => (
                    <div key={label}>
                        <dt>{label}</dt>
                        <dd>{value}</dd>
                    </div>
                ))}
            </dl>
        </LandingCard>
    );
}
