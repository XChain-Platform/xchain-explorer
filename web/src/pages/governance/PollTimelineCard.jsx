// Copyright © 2025–2026 Dankest, LLC
// Based on XChain Platform by Dankest, LLC – https://dankest.llc
//
// SPDX-License-Identifier: AGPL-3.0-or-later
//
// This file is part of XChain Platform. Licensed under the GNU Affero
// General Public License v3.0 or later; see LICENSE.md. A commercial
// license (without AGPL source-disclosure terms) is available -
// contact legal@dankest.llc.

import {
    CirclePlus,
    Flag,
    FlagOff,
    History,
    UserRound,
    Vote,
} from 'lucide-react';
import { fieldText } from '../../links/FieldLink.jsx';
import { addressHref } from '../../lists/addressHref.js';
import { ago, int, short } from '../../parts/format.js';
import { EventTimeline } from '../../parts/landing/EventTimeline.jsx';
import { LandingCard } from '../../parts/landing/LandingCard.jsx';
import { Tag } from '../../parts/Tag.jsx';
import {
    chainName,
    optionLabel,
    outcomeText,
    timelineRange,
} from './governanceStats.js';
import styles from './pollTimelineCard.module.css';

function AddressLink({ address, coin }) {
    return (
        <a
            className={styles.address}
            href={addressHref(address, coin)}
            title={address}
        >
            {short(address, 6, 6)}
        </a>
    );
}

function eventBody(item, latest, coin) {
    const address = <AddressLink address={item.address} coin={coin} />;
    if (item.kind === 'opened') return <>Poll opened by {address}</>;
    if (item.kind === 'ballot') {
        const choices = (item.choices ?? [])
            .map((choice) => optionLabel(latest, choice))
            .join(', ');
        return (
            <>
                {address} voted {choices}
                {item.replaced ? (
                    <> <Tag className={styles.tag} tone="warning">replaced ballot</Tag></>
                ) : null}
            </>
        );
    }
    if (item.kind === 'delegation') {
        if (item.delegate === null) return <>{address} cleared their delegation</>;
        return (
            <>
                {address} delegated to <AddressLink address={item.delegate} coin={coin} />
            </>
        );
    }
    return outcomeText(latest);
}

const EVENT_ICONS = Object.freeze({
    opened: CirclePlus,
    ballot: Vote,
    delegation: UserRound,
    finalized: Flag,
    failed: FlagOff,
});

function timelineItems(latest, coin) {
    return (latest.timeline ?? []).flatMap((item, index) => {
        const icon = EVENT_ICONS[item.kind];
        if (!icon) return [];
        return [{
            key: `${item.kind}:${item.action_index ?? index}`,
            icon,
            body: eventBody(item, latest, coin),
            sub: fieldText('block_index', item, coin, (block) => `block ${int(block)}`),
            aside: ago(item.timestamp),
        }];
    });
}

export function PollTimelineCard({ latest, coin }) {
    const note = latest?.timeline_truncated
        ? 'Showing the latest 10 ballots and delegations.'
        : null;

    return (
        <LandingCard
            icon={History}
            title="How the latest poll played out"
            window={latest === null ? null : timelineRange(latest)}
            note={note}
        >
            {latest === null ? (
                <p className={styles.empty}>
                    The timeline appears once a poll on {chainName(coin)} closes.
                </p>
            ) : (
                <EventTimeline
                    ariaLabel="Poll timeline"
                    items={timelineItems(latest, coin)}
                />
            )}
        </LandingCard>
    );
}
