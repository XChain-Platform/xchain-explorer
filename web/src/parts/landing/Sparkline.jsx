// Copyright © 2025–2026 Dankest, LLC
// Based on XChain Platform by Dankest, LLC – https://dankest.llc
//
// SPDX-License-Identifier: AGPL-3.0-or-later
//
// This file is part of XChain Platform. Licensed under the GNU Affero
// General Public License v3.0 or later; see LICENSE.md. A commercial
// license (without AGPL source-disclosure terms) is available -
// contact legal@dankest.llc.

const WIDTH = 72;
const HEIGHT = 24;

function polylinePoints(points) {
    const values = Array.isArray(points) ? points.map(Number) : [];
    if (values.length === 0) return '';

    const maximum = Math.max(0, ...values.filter(Number.isFinite));
    const xStep = values.length === 1 ? 0 : WIDTH / (values.length - 1);
    return values.map((value, index) => {
        const safeValue = Number.isFinite(value) ? Math.max(0, value) : 0;
        const x = index * xStep;
        const y = maximum === 0 ? HEIGHT : HEIGHT - (safeValue / maximum * HEIGHT);
        return `${x},${y}`;
    }).join(' ');
}

function Sparkline({ points, color, label }) {
    return (
        <svg
            width={WIDTH}
            height={HEIGHT}
            viewBox={`0 0 ${WIDTH} ${HEIGHT}`}
            role="img"
            aria-label={label}
        >
            <polyline
                points={polylinePoints(points)}
                fill="none"
                stroke={color}
                strokeWidth="1.5"
                vectorEffect="non-scaling-stroke"
            />
        </svg>
    );
}

export { Sparkline };
