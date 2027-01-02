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
import { dispenserRowPath } from '../../dispenser/dispenser.js';
import { addressHref } from '../../lists/addressHref.js';
import { Card } from '../../parts/Card.jsx';
import { amt, short } from '../../parts/format.js';
import { chainDescriptor } from '../../shell/SearchResults.jsx';
import { Lot } from './Lot.jsx';
import styles from './dispenserRecords.module.css';

const {
    Package, Repeat, Tag, User,
} = Lucide;

const RECORDS = Object.freeze([
    Object.freeze({
        key: 'biggest_stock',
        title: 'Biggest stock, all time',
        Icon: Package,
        tone: 'stock',
        detail: (row) => `${amt(row.escrow_remaining)} left of ${amt(row.give_escrow)}`,
    }),
    Object.freeze({
        key: 'cheapest_lot',
        title: 'Cheapest lot, all time',
        Icon: Tag,
        tone: 'price',
        detail: (row) => <Lot row={row} />,
    }),
    Object.freeze({
        key: 'most_attempted',
        title: 'Most attempted, all time',
        Icon: Repeat,
        tone: 'attempts',
        detail: (row) => `${row.tries} tries, ${row.valid} valid`,
    }),
]);

function Identity({ row, children, href }) {
    return (
        <span className={styles.identity}>
            <ChainBadge descriptor={chainDescriptor(row.coin)} size="sm" />
            <a href={href}>{children}</a>
        </span>
    );
}

function RecordCard({ definition, row }) {
    const { Icon } = definition;
    return (
        <Card as="article" className={styles.card}>
            <h3 className={styles.title}>
                <span className={`${styles.iconTile} ${styles[definition.tone]}`}>
                    <Icon aria-hidden="true" size={16} />
                </span>
                {definition.title}
            </h3>
            {row ? (
                <>
                    <Identity
                        row={row}
                        href={dispenserRowPath(row.coin, row)}
                    >
                        {row.give_tick}
                    </Identity>
                    <span className={styles.detail}>{definition.detail(row)}</span>
                </>
            ) : <span className={styles.empty}>None yet</span>}
        </Card>
    );
}

function BuyerCard({ buyer }) {
    return (
        <Card as="article" className={styles.card}>
            <h3 className={styles.title}>
                <span className={`${styles.iconTile} ${styles.buyer}`}>
                    <User aria-hidden="true" size={16} />
                </span>
                Top buyer, all time
            </h3>
            {buyer ? (
                <>
                    <Identity row={buyer} href={addressHref(buyer.address, buyer.coin)}>
                        <span className={styles.address}>{short(buyer.address)}</span>
                    </Identity>
                    <span className={styles.detail}>{buyer.valid_dispenses} valid dispenses</span>
                </>
            ) : <span className={styles.empty}>None yet</span>}
        </Card>
    );
}

export function DispenserRecords({ records = {} }) {
    return (
        <section className={styles.root} aria-labelledby="dispenser-records-title">
            <h2 id="dispenser-records-title" className={styles.heading}>Notable records</h2>
            <div className={styles.grid}>
                {RECORDS.map((definition) => (
                    <RecordCard
                        definition={definition}
                        key={definition.key}
                        row={records?.[definition.key]}
                    />
                ))}
                <BuyerCard buyer={records?.top_buyer} />
            </div>
        </section>
    );
}
