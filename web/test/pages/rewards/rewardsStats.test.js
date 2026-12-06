// Copyright © 2025–2026 Dankest, LLC
// Based on XChain Platform by Dankest, LLC – https://dankest.llc
//
// SPDX-License-Identifier: AGPL-3.0-or-later
//
// This file is part of XChain Platform. Licensed under the GNU Affero
// General Public License v3.0 or later; see LICENSE.md. A commercial
// license (without AGPL source-disclosure terms) is available -
// contact legal@dankest.llc.

import { describe, expect, it } from 'vitest';

import {
    activeDays,
    busiestDay,
    dailyBars,
    highlightAt,
    topShare,
    typicalDay,
    typeColor,
} from '../../../src/pages/rewards/rewardsStats.js';
import fixture from './rewardStats.fixture.json';

describe('reward statistics helpers', () => {
    it('finds the median, latest busiest day, threshold, and active days', () => {
        expect(typicalDay(fixture.daily)).toBe(2);
        expect(busiestDay(fixture.daily)).toEqual({ day: '2026-11-25', rewards: 8 });
        expect(highlightAt(fixture.daily)).toBe(6);
        expect(activeDays(fixture.daily)).toBe(83);
    });

    it('finds the leading reward type and its rounded share', () => {
        expect(topShare(fixture.by_type, fixture.rewards)).toEqual({
            type: 'anchor_bundle',
            percent: 85,
        });
    });

    it('uses chain colors for chain anchors and the palette for other types', () => {
        expect(typeColor('anchor_BTC', 5)).toBe('#F7931A');
        expect(typeColor('anchor_LTC', 4)).toBe('#345D9D');
        expect(typeColor('anchor_DOGE', 3)).toBe('#C2A633');
        expect(typeColor('anchor_bundle', 0)).toBe('#3D9BCB');
    });

    it('builds normal and busy bars with UTC labels', () => {
        const chart = dailyBars(fixture.daily, highlightAt(fixture.daily));
        const busy = chart.bars.find(({ key }) => key === '2026-11-25');
        const normal = chart.bars.find(({ key }) => key === '2026-08-30');

        expect(busy).toEqual({
            key: '2026-11-25',
            label: 'Nov 25',
            values: { normal: 0, busy: 8 },
        });
        expect(normal).toEqual({
            key: '2026-08-30',
            label: 'Aug 30',
            values: { normal: 2, busy: 0 },
        });
        expect(chart.series).toEqual([
            { key: 'normal', label: 'rewards', color: 'var(--xc-accent-primary)' },
            { key: 'busy', label: 'rewards on a busy day', color: 'var(--xc-success)' },
        ]);
    });
});
