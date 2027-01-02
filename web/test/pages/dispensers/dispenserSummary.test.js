// Copyright © 2025–2026 Dankest, LLC
// Based on XChain Platform by Dankest, LLC – https://dankest.llc
//
// SPDX-License-Identifier: AGPL-3.0-or-later
//
// This file is part of XChain Platform. Licensed under the GNU Affero
// General Public License v3.0 or later; see LICENSE.md. A commercial
// license (without AGPL source-disclosure terms) is available -
// contact legal@dankest.llc.

import { cleanup, render } from '@testing-library/react';
import { createElement } from 'react';
import { afterEach, describe, expect, it } from 'vitest';

import {
    STATUS_GROUPS,
    WINDOWS,
    defaultWindow,
    mergeSummaries,
    runwayDays,
    shareLeft,
    shortDay,
    statusGroupOf,
    statusGroups,
    stockText,
    weeklyBuckets,
} from '../../../src/pages/dispensers/dispenserSummary.js';
import { Lot } from '../../../src/pages/dispensers/Lot.jsx';
import fixture from '../../fixtures/dispenserSummary.json';

const NOW = 1765000000;
const lotOf = (row) => render(createElement(Lot, { row })).container;
const lotText = (row) => lotOf(row).textContent;

afterEach(cleanup);
const ENTRIES = ['TLTC', 'TBTC', 'TDOGE'].map((coin) => ({ coin, summary: fixture[coin] }));

describe('dispenser summary status helpers', () => {
    it('defines the display groups in order with the required presentation values', () => {
        expect(STATUS_GROUPS).toEqual([
            {
                key: 'open', label: 'Open', statuses: ['open'],
                color: 'var(--xc-success)', tone: 'success',
            },
            {
                key: 'closing', label: 'Closing', statuses: ['cancelling'],
                color: 'var(--xc-accent-primary)', tone: 'warning',
            },
            {
                key: 'empty', label: 'Empty', statuses: ['empty', 'max_dispenses_reached'],
                color: 'var(--xc-info)', tone: null,
            },
            {
                key: 'expired', label: 'Expired', statuses: ['expired'],
                color: 'var(--xc-warning-text)', tone: 'warning',
            },
            {
                key: 'cancelled', label: 'Cancelled', statuses: ['cancelled'],
                color: 'var(--xc-text-muted)', tone: null,
            },
            {
                key: 'invalid', label: 'Invalid', statuses: ['invalid'],
                color: 'var(--xc-danger-fg)', tone: 'danger',
            },
            {
                key: 'other', label: 'Other', statuses: ['unknown'],
                color: 'var(--xc-border-strong)', tone: null,
            },
        ]);
    });

    it('groups every merged status and resolves a row status', () => {
        const merged = mergeSummaries(ENTRIES);
        expect(statusGroups(merged.dispensers.by_status).map(({ label, count }) => (
            [label, count]
        ))).toEqual([
            ['Open', 18],
            ['Closing', 0],
            ['Empty', 6],
            ['Expired', 2],
            ['Cancelled', 2],
            ['Invalid', 3],
            ['Other', 0],
        ]);
        expect(statusGroupOf('max_dispenses_reached').key).toBe('empty');
        expect(statusGroupOf('future_status').key).toBe('other');
    });
});

describe('mergeSummaries', () => {
    it('sums network counts, time ranges, weekly values, and runway values', () => {
        const merged = mergeSummaries(ENTRIES);

        expect(merged.coin).toBeNull();
        expect(merged.now).toBe(NOW);
        expect(merged.dispensers).toEqual({
            total: 31,
            new_24h: 1,
            new_7d: 4,
            by_status: {
                open: 18,
                cancelling: 0,
                empty: 4,
                max_dispenses_reached: 2,
                expired: 2,
                cancelled: 2,
                invalid: 3,
                unknown: 0,
            },
        });
        expect(merged.dispenses).toMatchObject({
            total: 68,
            valid: 28,
            failed: 40,
            total_24h: 0,
            valid_24h: 0,
            total_7d: 0,
            valid_7d: 0,
            last_time: 1763617600,
            weeks_from: 1756080000,
        });
        expect(merged.dispenses.weekly.reduce((total, row) => (
            total + row.valid + row.failed
        ), 0)).toBe(68);
        expect(merged.dispenses.weekly.find(({ t }) => t === 1758499200)).toEqual({
            t: 1758499200,
            valid: 18,
            failed: 12,
        });
        expect(merged.runway).toMatchObject({ within_7d: 3, next_30d: 13 });
        expect(merged.runway.days.find(({ t }) => t === 1766534400)).toEqual({
            t: 1766534400,
            count: 8,
        });
    });

    it('re-ranks all boards and stamps every row with its chain', () => {
        const merged = mergeSummaries(ENTRIES);
        expect(merged.leaderboard.trending.all.map(({ coin, give_tick }) => (
            `${coin}:${give_tick}`
        ))).toEqual([
            'TDOGE:FAIRYWINK',
            'TDOGE:D0R1T0S',
            'TDOGE:papeto',
            'TDOGE:VILLAR',
            'TBTC:JAVIERTEST',
        ]);
        expect(merged.leaderboard.trending['24h']).toEqual([]);
        expect(merged.leaderboard.trending['7d']).toEqual([]);
        expect(merged.leaderboard.new.all.map(({ coin }) => coin)).toEqual([
            'TDOGE', 'TLTC', 'TBTC',
        ]);
        expect(merged.leaderboard.expiring_soon[0]).toMatchObject({
            coin: 'TDOGE', give_tick: 'VILLAR',
        });
        expect(merged.leaderboard.nearly_sold_out.map(({ coin, give_tick }) => (
            `${coin}:${give_tick}`
        ))).toEqual(['TBTC:JAVIERTEST', 'TDOGE:D0R1T0S', 'TDOGE:VILLAR']);
        const allRows = [
            ...Object.values(merged.leaderboard.trending).flat(),
            ...Object.values(merged.leaderboard.new).flat(),
            ...merged.leaderboard.expiring_soon,
            ...merged.leaderboard.nearly_sold_out,
            ...Object.values(merged.records).filter(Boolean),
        ];
        expect(allRows.every(({ coin }) => coin)).toBe(true);
    });

    it('chooses records using cross-chain rules rather than comparing coin prices', () => {
        const records = mergeSummaries(ENTRIES).records;
        expect(records.biggest_stock).toMatchObject({ coin: 'TDOGE', give_tick: 'papeto' });
        expect(stockText(records.biggest_stock)).toBe('99,400 of 100,000');
        expect(records.cheapest_lot).toMatchObject({ coin: 'TDOGE', give_tick: 'BAC0N' });
        expect(lotText(records.cheapest_lot)).toBe('1 BAC0N for 0.000015 DOGE');
        expect(records.most_attempted).toMatchObject({
            coin: 'TDOGE', give_tick: 'DOGESWAP', tries: 24, valid: 1,
        });
        expect(records.top_buyer).toEqual({
            coin: 'TDOGE',
            address: 'nWrkkyExampleBuyer6qvg2W',
            valid_dispenses: 4,
        });
    });

    it('uses BTC, LTC, DOGE order to break equal dispenser-count cheapest-lot ties', () => {
        const tied = ENTRIES.map(({ coin, summary }) => ({
            coin,
            summary: {
                ...summary,
                dispensers: { ...summary.dispensers, total: 10 },
            },
        }));
        expect(mergeSummaries(tied).records.cheapest_lot).toMatchObject({
            coin: 'TBTC',
            give_tick: 'JAVIERTEST',
        });
    });

    it('sorts sold-out shares with eight-place decimal division without number coercion', () => {
        const [first, ...rest] = ENTRIES;
        const closeRows = [
            { give_tick: 'HIGH', escrow_remaining: '9007199254740993.00000009', give_escrow: '10000000000000000' },
            { give_tick: 'LOW', escrow_remaining: '9007199254740993.00000001', give_escrow: '10000000000000000' },
        ];
        const entries = [
            {
                ...first,
                summary: {
                    ...first.summary,
                    leaderboard: { ...first.summary.leaderboard, nearly_sold_out: closeRows },
                },
            },
            ...rest.map((entry) => ({
                ...entry,
                summary: {
                    ...entry.summary,
                    leaderboard: { ...entry.summary.leaderboard, nearly_sold_out: [] },
                },
            })),
        ];
        expect(mergeSummaries(entries).leaderboard.nearly_sold_out.map(({ give_tick }) => give_tick))
            .toEqual(['LOW', 'HIGH']);
    });

    it('stamps a one-chain merge without mutating the fixture', () => {
        const original = fixture.TDOGE.leaderboard.trending.all[0];
        const merged = mergeSummaries([{ coin: 'TDOGE', summary: fixture.TDOGE }]);

        expect(merged.coin).toBe('TDOGE');
        expect(merged.dispensers.total).toBe(26);
        expect(merged.leaderboard.trending.all[0]).toMatchObject({
            coin: 'TDOGE',
            give_tick: 'FAIRYWINK',
        });
        expect(original).not.toHaveProperty('coin');
    });
});

describe('dispenser summary display helpers', () => {
    it('defines windows and selects the useful default', () => {
        expect(WINDOWS).toEqual([
            { key: '24h', label: '24 h' },
            { key: '7d', label: '7 days' },
            { key: 'all', label: 'All time' },
        ]);
        expect(defaultWindow(fixture.TDOGE.leaderboard.trending)).toBe('all');
        expect(defaultWindow(fixture.TDOGE.leaderboard.new)).toBe('7d');
    });

    it('zero-fills weekly data through now and caps the history at 104 weeks', () => {
        const merged = mergeSummaries(ENTRIES);
        const buckets = weeklyBuckets(merged.dispenses, merged.now);

        expect(buckets).toHaveLength(15);
        expect(buckets[0]).toEqual({ t: 1756080000, valid: 0, failed: 1 });
        expect(buckets.at(-1)).toEqual({ t: 1764547200, valid: 0, failed: 0 });
        expect(weeklyBuckets({
            weeks_from: 1000000000,
            weekly: [{ t: 1000000000, valid: 1, failed: 2 }],
        }, NOW)).toHaveLength(104);
    });

    it('builds 30 UTC runway days and keeps the earliest busiest tie', () => {
        const merged = mergeSummaries(ENTRIES);
        const result = runwayDays(merged.runway, merged.now);

        expect(result.days).toHaveLength(30);
        expect(result.days[0]).toEqual({ t: 1764979200, count: 0 });
        expect(result.busiest).toEqual({ t: 1766534400, count: 8 });
        expect(runwayDays({
            days: [
                { t: 1765065600, count: 2 },
                { t: 1765152000, count: 2 },
            ],
        }, NOW).busiest).toEqual({ t: 1765065600, count: 2 });
        expect(runwayDays({ days: [] }, NOW).busiest).toBeNull();
    });

    it('formats lots, stocks, shares, and UTC short dates', () => {
        const trending = mergeSummaries(ENTRIES).leaderboard.trending.all;
        expect(lotText(trending[0])).toBe('1 FAIRYWINK for 5 DOGE');
        expect(stockText(trending[0])).toBe('0 of 5');
        expect(shareLeft(trending[0])).toBe('0%');
        expect(shareLeft(trending[2])).toBe('99%');
        expect(lotText({
            give_ownership: true,
            give_tick: 'OWNIT',
            fiat: 'USD',
            fiat_amount: '12.50',
        })).toBe('Ownership of OWNIT for 12.5 USD');
        expect(stockText({ give_ownership: true })).toBe('Ownership');
        expect(shortDay(1756080000)).toBe('Aug 25');
        expect(shortDay(1766534400)).toBe('Dec 24');
    });
});
