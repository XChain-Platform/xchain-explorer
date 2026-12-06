// Copyright © 2025–2026 Dankest, LLC
// Based on XChain Platform by Dankest, LLC – https://dankest.llc
//
// SPDX-License-Identifier: AGPL-3.0-or-later
//
// This file is part of XChain Platform. Licensed under the GNU Affero
// General Public License v3.0 or later; see LICENSE.md. A commercial
// license (without AGPL source-disclosure terms) is available -
// contact legal@dankest.llc.

import { ChartPie } from 'lucide-react';
import { int } from '../../parts/format.js';
import { DonutChart } from '../../parts/landing/DonutChart.jsx';
import { LandingCard } from '../../parts/landing/LandingCard.jsx';
import styles from './ordersByStateCard.module.css';

const STATE_SEGMENTS = [
    ['complete', 'var(--orders-state-complete)', styles.complete],
    ['open', 'var(--orders-state-open)', styles.open],
    ['expired', 'var(--orders-state-expired)', styles.expired],
    ['cancelled', 'var(--orders-state-cancelled)', styles.cancelled],
    ['invalid', 'var(--orders-state-invalid)', styles.invalid],
    ['cancelling', 'var(--orders-state-cancelling)', styles.cancelling],
    ['expiring', 'var(--orders-state-expiring)', styles.expiring],
    ['unknown', 'var(--orders-state-unknown)', styles.unknown],
];

const STATE_COLOR_CLASSES = STATE_SEGMENTS.map(([, , className]) => className).join(' ');

function segmentsFor(data) {
    return STATE_SEGMENTS.map(([key, color]) => ({
        key,
        label: key,
        color,
        value: data.by_state[key],
    }));
}

function InvalidReasons({ data }) {
    if (data.by_state.invalid <= 0) return null;

    const reasons = data.invalid_reasons.map(({ label, count }) => ({ label, count }));
    if (data.invalid_other > 0) {
        reasons.push({ label: 'other reasons', count: data.invalid_other });
    }

    return (
        <section className={styles.reasons} aria-labelledby="invalid-reasons-title">
            <h4 className={styles.eyebrow} id="invalid-reasons-title">
                Why orders were invalid
            </h4>
            <ul className={styles.reasonList}>
                {reasons.map(({ label, count }) => (
                    <li className={styles.reason} key={label}>
                        <span>{label}</span>
                        <strong>{int(count)}</strong>
                    </li>
                ))}
            </ul>
        </section>
    );
}

export function OrdersByStateCard({ data }) {
    let body;
    if (data === null) {
        body = <p className={styles.status} aria-busy="true">Loading</p>;
    } else if (data.total === 0) {
        body = <p className={styles.status}>No orders yet.</p>;
    } else {
        body = (
            <>
                <DonutChart
                    segments={segmentsFor(data)}
                    centerValue={int(data.total)}
                    centerLabel={data.total === 1 ? 'order' : 'orders'}
                    ariaLabel="Orders by state"
                />
                <InvalidReasons data={data} />
            </>
        );
    }

    return (
        <LandingCard
            icon={ChartPie}
            title="Orders by state"
            window="all time"
            className={STATE_COLOR_CLASSES}
        >
            {body}
        </LandingCard>
    );
}
