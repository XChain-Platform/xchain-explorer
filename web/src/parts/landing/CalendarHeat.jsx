// Copyright © 2025–2026 Dankest, LLC
// Based on XChain Platform by Dankest, LLC – https://dankest.llc
//
// SPDX-License-Identifier: AGPL-3.0-or-later
//
// This file is part of XChain Platform. Licensed under the GNU Affero
// General Public License v3.0 or later; see LICENSE.md. A commercial
// license (without AGPL source-disclosure terms) is available -
// contact legal@dankest.llc.

import { Card } from '../Card.jsx';
import styles from './calendarHeat.module.css';

const GAP = 3;
const LABEL_GUTTER = 30;
const MONTH_GUTTER = 20;
const MONTH_LABEL_GAP = 40;
const MONTHS = [
    'Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun',
    'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec',
];

function utcDate(day) {
    return new Date(`${day}T00:00:00Z`);
}

function shortDay(day) {
    const date = utcDate(day);
    return `${MONTHS[date.getUTCMonth()]} ${date.getUTCDate()}`;
}

export function heatLevel(value, max) {
    if (value === 0) return 0;
    return 1 + Math.min(
        3,
        Math.floor(((value - 1) / Math.max(1, max - 1)) * 4),
    );
}

export function calendarCells(days) {
    if (days.length === 0) return [];

    const firstDate = utcDate(days[0].day);
    const firstTime = firstDate.getTime();
    const firstRow = firstDate.getUTCDay();
    const max = Math.max(...days.map(({ value }) => value));

    return days.map(({ day, value }) => {
        const date = utcDate(day);
        const elapsedDays = Math.round((date.getTime() - firstTime) / 86_400_000);
        return {
            column: Math.floor((firstRow + elapsedDays) / 7),
            row: date.getUTCDay(),
            level: heatLevel(value, max),
            day,
            value,
        };
    });
}

function calendarMonths(cells, step) {
    const labelled = new Set();
    const months = [];
    let previousX = -Infinity;

    cells.filter(({ row }) => row === 0).forEach((cell) => {
        const monthKey = cell.day.slice(0, 7);
        const x = LABEL_GUTTER + cell.column * step;
        if (labelled.has(monthKey) || x - previousX < MONTH_LABEL_GAP) return;

        labelled.add(monthKey);
        previousX = x;
        months.push({
            column: cell.column,
            label: MONTHS[utcDate(cell.day).getUTCMonth()],
        });
    });

    return months;
}

export function CalendarHeat({ days, cell = 32, ariaLabel }) {
    const cells = calendarCells(days);
    const step = cell + GAP;
    const columns = cells.length === 0
        ? 0
        : Math.max(...cells.map(({ column }) => column)) + 1;
    const width = LABEL_GUTTER + columns * step;
    const height = MONTH_GUTTER + 7 * step;
    const months = calendarMonths(cells, step);

    return (
        <Card className={styles.card}>
            <div className={styles.chartWrap}>
                <svg
                    className={styles.chart}
                    width={width}
                    height={height}
                    viewBox={`0 0 ${width} ${height}`}
                    role="img"
                    aria-label={ariaLabel}
                >
                    {[
                        { row: 1, label: 'Mon' },
                        { row: 3, label: 'Wed' },
                        { row: 5, label: 'Fri' },
                    ].map(({ row, label }) => (
                        <text
                            className={styles.axisLabel}
                            x="0"
                            y={MONTH_GUTTER + row * step + cell - 3}
                            key={label}
                        >
                            {label}
                        </text>
                    ))}
                    {months.map(({ column, label }) => (
                        <text
                            className={styles.axisLabel}
                            data-month-label="true"
                            x={LABEL_GUTTER + column * step}
                            y="12"
                            key={`${column}-${label}`}
                        >
                            {label}
                        </text>
                    ))}
                    {cells.map(({ column, row, level, day, value }) => (
                        <rect
                            className={`${styles.cell} ${styles[`level${level}`]}`}
                            x={LABEL_GUTTER + column * step}
                            y={MONTH_GUTTER + row * step}
                            width={cell}
                            height={cell}
                            rx="3"
                            key={day}
                        >
                            <title>{`${shortDay(day)}: ${value}`}</title>
                        </rect>
                    ))}
                </svg>
            </div>
            <div className={styles.legend}>
                <span>none</span>
                {[0, 1, 2, 3, 4].map((level) => (
                    <span
                        className={`${styles.swatch} ${styles[`level${level}`]}`}
                        aria-hidden="true"
                        key={level}
                    />
                ))}
                <span>most</span>
            </div>
        </Card>
    );
}
