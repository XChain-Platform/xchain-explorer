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

import { CHAIN_LABELS, baseOf } from '../../api/networks.js';
import { LandingCard } from '../../parts/landing/LandingCard.jsx';
import { MatchesSettledCard } from './MatchesSettledCard.jsx';
import { OrdersByChainCard } from './OrdersByChainCard.jsx';
import { OrdersByStateCard } from './OrdersByStateCard.jsx';
import { OrdersPerDayCard } from './OrdersPerDayCard.jsx';
import { OrdersPerWeekCard } from './OrdersPerWeekCard.jsx';
import { loadOrderStats } from './orderStats.js';
import styles from './ordersLanding.module.css';

function joinedNames(coins) {
    const names = coins.map((coin) => CHAIN_LABELS[baseOf(coin)] ?? coin);
    if (names.length < 2) return names[0] ?? '';
    return `${names.slice(0, -1).join(', ')} and ${names.at(-1)}`;
}

function CountingCard({ icon, title, window }) {
    return (
        <LandingCard icon={icon} title={title} window={window}>
            <p className={styles.counting}>Still counting</p>
        </LandingCard>
    );
}

function sectionIsCounting(data, field) {
    return data !== null && (data.coins.length === 0 || data[field] === null);
}

function OrdersSection({ data, field, card: Card, icon, title, window }) {
    return sectionIsCounting(data, field) ? (
        <CountingCard icon={icon} title={title} window={window} />
    ) : (
        <Card data={data} />
    );
}

export function OrdersBody({ data, coin }) {
    const networkView = coin === null;

    return (
        <div className={styles.body}>
            {data?.failed.length > 0 ? (
                <p className={styles.unavailable}>
                    Order stats for {joinedNames(data.failed)} are unavailable right now.
                </p>
            ) : null}
            <div className={styles.topRow}>
                <OrdersSection
                    data={data}
                    field="weekly"
                    card={OrdersPerWeekCard}
                    icon={Lucide.ChartColumn}
                    title="Orders per week"
                    window="all time, by week"
                />
                <OrdersSection
                    data={data}
                    field="by_state"
                    card={OrdersByStateCard}
                    icon={Lucide.ChartPie}
                    title="Orders by state"
                    window="all time"
                />
            </div>
            <div className={networkView ? styles.bottomRow : styles.bottomRowChain}>
                <OrdersSection
                    data={data}
                    field="daily"
                    card={OrdersPerDayCard}
                    icon={Lucide.CalendarDays}
                    title="Orders per day"
                    window="last 14 days"
                />
                <OrdersSection
                    data={data}
                    field="matches"
                    card={MatchesSettledCard}
                    icon={Lucide.Handshake}
                    title="How matches settled"
                    window="all time"
                />
                {networkView ? (
                    <OrdersSection
                        data={data}
                        field="by_chain"
                        card={OrdersByChainCard}
                        icon={Lucide.ChartBar}
                        title="Orders by chain"
                        window="all time"
                    />
                ) : null}
            </div>
        </div>
    );
}

export function ordersSub({ coins, data }) {
    const suffix = coins.length > 1 ? ', every chain' : '';
    if (data && data.failed.length === 0 && typeof data.total === 'number') {
        return `${data.total.toLocaleString('en-US')} orders, newest first${suffix}`;
    }
    return `Newest first${suffix}`;
}

export const ordersLanding = Object.freeze({
    load: ({ client, coins }) => loadOrderStats({
        coins,
        readOne: (one) => client.read('orderStats', { COIN: one }),
    }),
    Body: OrdersBody,
    listTitle: 'All orders',
    listSub: ordersSub,
});
