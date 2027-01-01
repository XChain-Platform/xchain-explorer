/*********************************************************************
 *
 * Copyright © 2025–2026 Dankest, LLC
 * Based on XChain Platform by Dankest, LLC – https://dankest.llc
 *
 * SPDX-License-Identifier: AGPL-3.0-or-later
 *
 * This file is part of XChain Platform. Licensed under the GNU Affero
 * General Public License v3.0 or later; see LICENSE.md. A commercial
 * license (without AGPL source-disclosure terms) is available -
 * contact legal@dankest.llc.
 *
 *********************************************************************/

import { describe, expect, it } from 'vitest';

import { amountToReach, judgePayment, largestSure, planPayment } from '../../src/pages/shop/planPayment.js';

const TDOGE = Object.freeze({ code: 'TDOGE', decimals: 8 });
const CANDY_ADDRESS = 'nWuW1nUtDapajC99Vq99UHAAgXV35x3AS8';

function machine(overrides = {}) {
    return {
        action_index: 1,
        get_amount: '1',
        give_amount: '1',
        give_escrow: '100',
        state: { status: 'open', give_remaining: '100' },
        give_ownership: 0,
        get_coin: 'TDOGE',
        get_address: CANDY_ADDRESS,
        get_tick: null,
        give_tick: 'TOKEN',
        fiat_amount: null,
        ...overrides,
    };
}

function candyMachines() {
    const twizzlers = machine({
        action_index: 3032,
        get_amount: '0.00001929',
        give_tick: '*TW1ZZLERS*',
        give_escrow: '29',
        state: { status: 'open', give_remaining: '29' },
    });
    const snickers = machine({
        action_index: 3018,
        get_amount: '0.0000193',
        give_tick: 'SN1CKERS',
    });
    return { machines: [twizzlers, snickers] };
}

describe('amountToReach', () => {
    const stocked = (index, price, left) => machine({
        action_index: index, get_amount: price, state: { status: 'open', give_remaining: String(left) },
    });

    it.each([
        ['its price when it is the oldest', [], '2'],
        ['its price past dearer ones', [stocked(1, '5', 3)], '2'],
        ['the whole stock of cheaper ones more', [stocked(1, '1', 10), stocked(2, '2', 1)], '14'],
        ['what a dearer one takes on the way', [stocked(1, '5', 1), stocked(2, '1', 10)], '17'],
        ['what a dearer one takes again and again', [stocked(1, '5', 3), stocked(2, '1', 10)], '27'],
        ['nothing for one that is empty', [stocked(1, '1', 0)], '2'],
    ])('names %s', (name, older, amount) => {
        const target = stocked(9, '2', 4);
        const machines = [target, stocked(10, '1', 50), ...older];
        const bought = (value) => planPayment(machines, value, TDOGE).lines.some(({ id }) => id === 9);
        expect(amountToReach(machines, target, TDOGE)).toBe(amount);
        expect([bought(amount), bought(String(Number(amount) - 0.00000001))]).toEqual([true, false]);
    });

    it('stays quick behind a dearer one with a huge stock', () => {
        const machines = [stocked(1, '3', 10 ** 15), stocked(2, '2', 10 ** 15), stocked(9, '2', 4)];
        expect(planPayment(machines, amountToReach(machines, machines[2], TDOGE), TDOGE).lines.at(-1).id).toBe(9);
    });

    it('works once through the dispensers, whatever their stock and price', () => {
        const machines = [stocked(1, '2', 10n ** 12n), stocked(2, '1', 1), stocked(9, '1', 1)];
        expect(amountToReach(machines, machines[2], TDOGE)).toBe('2000000000002');
        const many = Array.from({ length: 100 }, (_, index) => stocked(
            index + 1, index % 2 ? '0.00000001' : '20999999.99999999', 10n ** 30n,
        ));
        const began = performance.now();
        const needed = amountToReach(many, many[99], TDOGE);
        expect(planPayment(many, needed, TDOGE).lines.at(-1).id).toBe(100);
        expect(performance.now() - began).toBeLessThan(500);
    });

    it('names nothing without a price', () => {
        expect(amountToReach([], machine({ get_amount: null }), TDOGE)).toBeNull();
    });
});

describe('planPayment', () => {
    it('reproduces the recorded two-vend TDOGE outcome at the candy address', () => {
        const { machines } = candyMachines();

        expect(planPayment(machines, '0.0000386', TDOGE)).toEqual({
            lines: [{
                id: 3018,
                tick: 'SN1CKERS',
                vends: '2',
                gets: '2',
                spends: '0.0000386',
            }],
            spent: '0.0000386',
            change: '0',
            uncertain: null,
        });
    });

    it('buys one SN1CKERS for the recorded single-vend amount', () => {
        const { machines } = candyMachines();
        const plan = planPayment(machines, '0.0000193', TDOGE);

        expect(plan.lines).toEqual([{
            id: 3018,
            tick: 'SN1CKERS',
            vends: '1',
            gets: '1',
            spends: '0.0000193',
        }]);
        expect(plan.spent).toBe('0.0000193');
        expect(plan.change).toBe('0');
        expect(plan.uncertain).toBeNull();
    });

    it('buys nothing below every price', () => {
        const { machines } = candyMachines();
        const plan = planPayment(machines, '0.00001', TDOGE);

        expect(plan.lines).toEqual([]);
        expect(plan.spent).toBe('0');
        expect(plan.change).toBe('0.00001');
        expect(plan.uncertain).toBeNull();
    });

    it('caps vends at whole fills remaining in stock', () => {
        const stocked = machine({
            get_amount: '1',
            give_amount: '1.5',
            state: { status: 'open', give_remaining: '3.2' },
        });
        const plan = planPayment([stocked], '10', TDOGE);

        expect(plan.lines[0]).toEqual({
            id: 1,
            tick: 'TOKEN',
            vends: '2',
            gets: '3',
            spends: '2',
        });
        expect(plan.change).toBe('8');
    });

    it('caps an ownership dispenser at one vend', () => {
        const ownership = machine({ give_ownership: 1, give_amount: null, give_escrow: null });
        const plan = planPayment([ownership], '4', TDOGE);

        expect(plan.lines[0].vends).toBe('1');
        expect(plan.lines[0].gets).toBe('Ownership of');
        expect(plan.spent).toBe('1');
        expect(plan.change).toBe('3');
    });

    it('spends against machines oldest first instead of cheapest first', () => {
        const newer = machine({ action_index: 20, get_amount: '1', give_tick: 'NEW' });
        const older = machine({ action_index: 10, get_amount: '2', give_tick: 'OLD' });
        const plan = planPayment([newer, older], '3', TDOGE);

        expect(plan.lines.map(({ id, vends }) => [id, vends])).toEqual([[10, '1'], [20, '1']]);
        expect(plan.spent).toBe('3');
        expect(plan.uncertain).toBeNull();
    });

    it('drains the shared payment before pricing a later matching machine', () => {
        const older = machine({
            action_index: 10,
            get_amount: '2',
            give_escrow: '1',
            state: { status: 'open', give_remaining: '1' },
            give_tick: 'OLD',
        });
        const newer = machine({ action_index: 20, get_amount: '2', give_tick: 'NEW' });
        const plan = planPayment([newer, older], '3', TDOGE);

        expect(plan.lines.map(({ id, spends }) => [id, spends])).toEqual([[10, '2']]);
        expect(plan.change).toBe('1');
        expect(plan.uncertain).toBeNull();
    });

    it('uses token decimals without floating-point rounding', () => {
        const tokenMachine = machine({
            get_coin: 'TBTC',
            get_tick: 'PAY',
            get_amount: '0.1',
            give_amount: '0.25',
            give_tick: 'BOUGHT',
        });
        const plan = planPayment([tokenMachine], '0.3', { code: 'PAY', decimals: 3 });

        expect(plan.lines[0]).toEqual({
            id: 1,
            tick: 'BOUGHT',
            vends: '3',
            gets: '0.75',
            spends: '0.3',
        });
        expect(plan.change).toBe('0');
    });

    it('ends the calculation at a fiat-priced machine', () => {
        const fiat = machine({ action_index: 40, fiat_amount: '2.50' });
        const plan = planPayment([fiat], '5', TDOGE);

        expect(plan.lines).toEqual([]);
        expect(plan.spent).toBe('0');
        expect(plan.change).toBe('5');
        expect(plan.uncertain).toEqual({ machine: fiat, doubt: 'is priced in dollars' });
    });

    it('accepts cancelling status and numeric token decimals from API data', () => {
        const tokenMachine = machine({
            state: undefined,
            current_status: 'CANCELLING',
            get_coin: 'TBTC',
            get_tick: 'PAY',
            get_amount: '0.125',
        });
        const plan = planPayment([tokenMachine], '0.250', { code: 'PAY', decimals: '3' });

        expect(plan.lines[0].vends).toBe('2');
        expect(plan.spent).toBe('0.25');
        expect(plan.change).toBe('0');
    });

    it('treats an empty get tick as a native-coin price', () => {
        const nativeMachine = machine({ get_tick: '', get_coin: 'TDOGE' });

        expect(planPayment([nativeMachine], '1', TDOGE).lines[0].id).toBe(1);
    });

    it('counts no more purchases at one dispenser than the chain and leaves the rest to the next', () => {
        const bulk = machine({
            get_amount: '0.00000001',
            give_escrow: '9007199254740993',
            state: { status: 'open', give_remaining: '9007199254740993' },
        });
        const plan = planPayment([bulk], '90071992.54740993', TDOGE);

        expect(plan.lines[0].vends).toBe('9007199254740991');
        expect(plan.lines[0].gets).toBe('9007199254740991');
        expect(plan.spent).toBe('90071992.54740991');
        expect(plan.change).toBe('0.00000002');

        const next = machine({ action_index: 2, get_amount: '0.00000002' });
        const both = planPayment([bulk, next], '90071992.54740993', TDOGE);
        expect(both.lines.map(({ id, vends }) => [id, vends])).toEqual([[1, '9007199254740991'], [2, '1']]);
        expect(both.change).toBe('0');
        expect(amountToReach([bulk, next], next, TDOGE)).toBe('90071992.54740993');
    });

    it('says nothing about any amount while the decimals are not known', () => {
        for (const decimals of [null, undefined, 19, -1, 1.5, 1e20, 'many']) {
            expect(planPayment([machine()], '1', { code: 'TDOGE', decimals })).toEqual({
                lines: [], spent: '0', change: '0', uncertain: null, unchecked: true,
            });
            expect(amountToReach([machine()], machine(), { code: 'TDOGE', decimals })).toBeNull();
        }
    });

    it('takes no amount with more decimals than there are', () => {
        const whole = { code: 'TDOGE', decimals: 0 };
        expect(planPayment([machine()], '1.5', whole).lines).toEqual([]);
        expect(planPayment([machine()], '1.50', { code: 'TDOGE', decimals: 1 }).lines[0].vends).toBe('1');
    });

    it.each([
        ['price finer than the coin', { get_amount: '0.000000015' }],
        ['price that is no number', { get_amount: '1e-7' }],
        ['price longer than any number here', { get_amount: '9'.repeat(5000) }],
        ['unusable stock', { state: { status: 'open', give_remaining: '?' } }],
    ])('ends the calculation at a %s', (name, over) => {
        const odd = machine(over);
        const plan = planPayment([odd, machine({ action_index: 2 })], '5', TDOGE);
        expect(plan.lines).toEqual([]);
        expect(plan.uncertain.machine).toBe(odd);
    });
});

describe('the largest payment whose result is sure', () => {
    const UNIT = Object.freeze({ code: 'PAY', decimals: 0 });
    const HELD = { payment_limits: { blocked_by: null, changing: true, buyers: [] } };
    const LIMITED = { payment_limits: { blocked_by: null, changing: false, buyers: ['dispenser'] } };
    const OPEN = { payment_limits: { blocked_by: null, changing: false, buyers: [] } };
    const SETS = [
        [[5, 2], [3, 4, HELD], [1, 9]],
        [[7, 1, HELD], [4, 3], [2, 2, LIMITED], [1, 1]],
        [[6, 2, LIMITED], [5, 5, HELD], [3, 3]],
        [[2, 3], [9, 1]],
    ];
    const rows = (set) => set.map(([price, stock, limits = OPEN], index) => machine({
        action_index: index + 1, address: 'pay', status: 'valid', get_tick: 'PAY', get_amount: String(price),
        current_expiration: (Date.now() / 1000) + 1e6, state: { status: 'open', give_remaining: String(stock) }, ...limits,
    }));

    it.each(SETS.flatMap((set) => [[set, false], [set, true]]))('is found for every amount at %j, with unread ones %s', (set, missing) => {
        const planFor = (amount) => judgePayment(rows(set), amount, UNIT, { coin: 'TDOGE', missing });
        for (let amount = 0; amount <= 45; amount += 1) {
            let best = '';
            for (let less = amount; less > 0 && best === ''; less -= 1) {
                const plan = planFor(String(less));
                if (plan.sure && plan.change === '0') best = String(less);
            }
            expect(largestSure(String(amount), planFor), String(amount)).toBe(best);
        }
    });
});
