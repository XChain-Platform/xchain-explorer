// Copyright © 2025–2026 Dankest, LLC
// Based on XChain Platform by Dankest, LLC – https://dankest.llc
//
// SPDX-License-Identifier: AGPL-3.0-or-later
//
// This file is part of XChain Platform. Licensed under the GNU Affero
// General Public License v3.0 or later; see LICENSE.md. A commercial
// license (without AGPL source-disclosure terms) is available -
// contact legal@dankest.llc.

import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { cleanup, render, within } from '@testing-library/react';
import { afterEach, describe, expect, it } from 'vitest';

import { DispenserTotals } from '../../../src/pages/dispensers/DispenserTotals.jsx';
import { mergeSummaries } from '../../../src/pages/dispensers/dispenserSummary.js';
import fixture from '../../fixtures/dispenserSummary.json';

const COINS = ['TBTC', 'TLTC', 'TDOGE'];
const LABELS = ['dispensers', 'open', 'dispenses', 'valid', 'new in the last 7 days', 'last dispense'];
const chain = (coin, changes = {}) => ({ coin, summary: { ...fixture[coin], ...changes }, error: null });
const failed = (coin) => ({ coin, summary: null, error: new Error('offline') });
const counting = (coin) => chain(coin, {
    dispensers: null, dispenses: null, counting: ['dispenser', 'dispense_week'],
});

function show(chains) {
    const view = render(<DispenserTotals chains={chains} merged={mergeSummaries(chains)} />);
    const totals = view.getByRole('group', { name: 'Dispenser totals' });
    return {
        view,
        labels: [...totals.querySelectorAll('dt')].map((node) => node.textContent),
        values: [...totals.querySelectorAll('dd')].map((node) => node.textContent),
        entry: (name) => view.getByRole('group', { name: `${name} summary` }),
        entries: () => view.queryAllByRole('group', { name: /summary$/ }),
    };
}

afterEach(cleanup);

describe('DispenserTotals', () => {
    it('shows the totals of every network over one entry per network, in one card', () => {
        const { view, labels, values, entry, entries } = show(COINS.map((coin) => chain(coin)));

        expect(view.container.querySelectorAll('section')).toHaveLength(1);
        expect(labels).toEqual(LABELS);
        expect(values.slice(0, 2)).toEqual(['31', '18']);
        expect(values.at(-1)).toMatch(/ago$/);
        expect(entries()).toHaveLength(3);
        expect(entry('Dogecoin').textContent)
            .toContain('26 dispensers · 18 open · 64 dispenses · 25 valid');
    });

    it('keeps the last dispense and the other statuses of each network', () => {
        const never = chain('TLTC', { dispenses: { ...fixture.TLTC.dispenses, last_time: null } });
        const { entry } = show([chain('TBTC'), never]);

        expect(within(entry('Bitcoin')).getByText(/^last dispense .* ago$/)).toBeTruthy();
        expect(entry('Bitcoin').textContent).toContain('1 expired · 1 cancelled');
        expect(within(entry('Litecoin')).getByText('no dispenses yet')).toBeTruthy();
    });

    it('names a network that did not answer and leaves its figures out', () => {
        const { view, values, entry } = show([chain('TBTC'), chain('TDOGE'), failed('TLTC')]);

        expect(values[0]).toBe('28');
        expect(view.getByText('These figures leave out Litecoin, which did not answer.')).toBeTruthy();
        expect(within(entry('Litecoin')).getByText("Could not load this chain's summary.")).toBeTruthy();
        expect(entry('Litecoin').textContent).not.toMatch(/\d|dispenses yet/);
    });

    it('shows no total and no zero while one network is still counting', () => {
        const { values, entry } = show([chain('TBTC'), chain('TDOGE'), counting('TLTC')]);

        expect(values).toEqual(Array(6).fill('Still counting'));
        expect(within(entry('Litecoin')).getByText('Still counting')).toBeTruthy();
        expect(entry('Litecoin').textContent).not.toMatch(/\d|dispenses yet/);
        expect(entry('Dogecoin').textContent).toContain('26 dispensers');
    });

    it('keeps the totals that are known while only dispenses are counting', () => {
        const { values } = show([chain('TBTC'), chain('TDOGE', { counting: ['dispense_week'] })]);

        expect(values[0]).toBe('28');
        expect([values[2], values[3], values[5]]).toEqual(Array(3).fill('Still counting'));
    });

    it('shows only the totals when one network is chosen', () => {
        const { values, entries } = show([chain('TDOGE')]);

        expect(values.slice(0, 4)).toEqual(['26', '18', '64', '25']);
        expect(entries()).toHaveLength(0);
    });

    it('gives eight networks an entry each, in lines that fill the width', () => {
        const more = ['AAA', 'BBB', 'CCC', 'DDD', 'EEE'].map((coin) => (
            { coin, summary: fixture.TDOGE, error: null }
        ));
        const { entries, entry } = show([...COINS.map((coin) => chain(coin)), ...more]);
        const css = readFileSync(
            resolve(process.cwd(), 'web/src/pages/dispensers/dispenserTotals.module.css'),
            'utf8',
        );

        expect(entries()).toHaveLength(8);
        expect(entry('EEE').textContent).toContain('26 dispensers');
        expect(css).toMatch(/\.networkRow \{[^}]*flex-wrap: wrap/);
        expect(css).toMatch(/\.network \{[^}]*flex: 1 1 280px/);
    });
});
