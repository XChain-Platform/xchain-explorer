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
import * as Lucide from 'lucide-react';
import { TokenIcon } from '../../actions/TokenIcon.jsx';
import { baseOf, CHAIN_LABELS } from '../../api/networks.js';
import { PageLink } from '../../links/FieldLink.jsx';
import { addressHref } from '../../lists/addressHref.js';
import { ago, amt, formatPercentage, int, short } from '../../parts/format.js';
import { LandingCard } from '../../parts/landing/LandingCard.jsx';
import { RankedList } from '../../parts/landing/RankedList.jsx';
import { SegmentBar } from '../../parts/landing/SegmentBar.jsx';
import { Tag } from '../../parts/Tag.jsx';
import { chainDescriptor } from '../../shell/SearchResults.jsx';
import styles from './addressLists.module.css';

function addressIdentity(coin, address) {
    return (
        <span className={styles.identity}>
            <span className={styles.chainBadge}>
                <ChainBadge descriptor={chainDescriptor(coin)} size="sm" />
            </span>
            <a
                className={styles.addressLink}
                href={addressHref(address, coin)}
                title={address}
            >
                {short(address, 8, 8)}
            </a>
        </span>
    );
}

function actionCount(value) {
    return `${int(value)} ${Number(value) === 1 ? 'action' : 'actions'} so far`;
}

function newestItems(rows) {
    return rows.map((row) => ({
        key: `${row.coin}:${row.address}`,
        primary: addressIdentity(row.coin, row.address),
        secondary: (
            <span className={styles.secondary}>
                <span>first action</span>
                {row.first_action != null ? <Tag>{row.first_action}</Tag> : null}
                <span>{actionCount(row.actions)}</span>
            </span>
        ),
        value: ago(row.first_time),
    }));
}

export function NewestAddresses({ data }) {
    const unavailable = data?.used_total === null;
    const rows = unavailable ? [] : data?.newest ?? [];

    return (
        <LandingCard
            icon={Lucide.UserPlus}
            title="Newest addresses"
            window="by first action, newest first"
        >
            <RankedList
                items={newestItems(rows)}
                ariaLabel="Newest addresses"
                emptyText={unavailable
                    ? 'Newest addresses are not available right now.'
                    : 'No address has sent an action yet.'}
                loading={data === null}
            />
        </LandingCard>
    );
}

function supplyPercent(percent) {
    return `${formatPercentage(percent)} percent of supply`;
}

function holderItems(holders) {
    return holders.rows.map((row) => {
        const percentLabel = row.percent == null ? null : supplyPercent(row.percent);
        return {
            key: row.address,
            primary: addressIdentity(holders.coin, row.address),
            secondary: percentLabel,
            extra: percentLabel === null ? null : (
                <SegmentBar
                    segments={[
                        {
                            key: 'held',
                            label: 'held',
                            value: Number(row.percent),
                            color: 'var(--xc-accent-text)',
                        },
                        {
                            key: 'rest',
                            label: 'rest',
                            value: 100 - Number(row.percent),
                            color: 'var(--xc-border)',
                        },
                    ]}
                    ariaLabel={percentLabel}
                    legend={false}
                />
            ),
            value: amt(row.amount, 2),
        };
    });
}

function holderEmptyText(holders) {
    if (holders.status === 'missing') {
        const chain = CHAIN_LABELS[baseOf(holders.coin)] ?? holders.coin;
        return `${holders.tick} is not issued on ${chain} yet.`;
    }
    if (holders.status === 'failed') {
        return 'Biggest holders are not available right now.';
    }
    return `No address holds ${holders.tick} yet.`;
}

export function BiggestHolders({ data }) {
    const holders = data?.holders ?? null;
    const isAvailable = holders?.status === 'ok';
    const tick = holders?.tick ?? 'XCHAIN';
    const chain = isAvailable
        ? CHAIN_LABELS[baseOf(holders.coin)] ?? holders.coin
        : null;
    const rows = isAvailable ? holderItems(holders) : [];

    return (
        <LandingCard icon={Lucide.Crown} title="Biggest holders" window="right now">
            {isAvailable ? (
                <p className={styles.holderHead}>
                    <TokenIcon coin={holders.coin} tick={tick} />
                    <span>
                        <strong>
                            <PageLink kind="token" value={tick} coin={holders.coin}>{tick}</PageLink>
                        </strong>
                        {` on ${chain}, ${int(holders.holder_count)} ${
                            Number(holders.holder_count) === 1 ? 'holder' : 'holders'
                        }`}
                    </span>
                </p>
            ) : null}
            <RankedList
                items={rows}
                ariaLabel={`Biggest ${tick} holders`}
                emptyText={holders === null
                    ? `No address holds ${tick} yet.`
                    : holderEmptyText(holders)}
                loading={data === null}
            />
        </LandingCard>
    );
}
