// Copyright © 2025–2026 Dankest, LLC
// Based on XChain Platform by Dankest, LLC – https://dankest.llc
//
// SPDX-License-Identifier: AGPL-3.0-or-later
//
// This file is part of XChain Platform. Licensed under the GNU Affero
// General Public License v3.0 or later; see LICENSE.md. A commercial
// license (without AGPL source-disclosure terms) is available -
// contact legal@dankest.llc.

import styles from './squareGrid.module.css';

export function squareGridLayout(total, segments, maxSquares = 200) {
    const perSquare = total <= maxSquares ? 1 : Math.ceil(total / maxSquares);
    const squares = total > 0 ? Math.ceil(total / perSquare) : 0;
    const lit = segments.map(({ key, value, color }) => ({
        key,
        color,
        count: value > 0 ? Math.max(1, Math.round(value / perSquare)) : 0,
    }));
    let litCount = lit.reduce((sum, segment) => sum + segment.count, 0);

    while (litCount > squares) {
        const segment = lit.findLast(({ count }) => count > 0);
        segment.count -= 1;
        litCount -= 1;
    }

    return { perSquare, squares, lit };
}

function SquareGrid({ total, segments, maxSquares = 200, label }) {
    const layout = squareGridLayout(total, segments, maxSquares);
    if (layout.squares === 0) return null;

    const litSquares = layout.lit.flatMap((segment) => (
        Array.from({ length: segment.count }, (_, index) => ({
            key: `${segment.key}-${index}`,
            color: segment.color,
        }))
    ));

    return (
        <div className={styles.grid} role="img" aria-label={label}>
            {Array.from({ length: layout.squares }, (_, index) => {
                const square = litSquares[index];
                return (
                    <span
                        aria-hidden="true"
                        key={square?.key ?? `unlit-${index}`}
                        style={{ background: square?.color ?? 'var(--xc-border)' }}
                    />
                );
            })}
        </div>
    );
}

export { SquareGrid };
