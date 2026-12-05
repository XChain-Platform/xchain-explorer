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

import { planPayment } from '../../src/pages/shop/planPayment.js';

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
    return { machines: [twizzlers, snickers], snickers, twizzlers };
}

describe('planPayment', () => {
    it('reproduces the recorded two-vend TDOGE outcome at the candy address', () => {
        const { machines, twizzlers } = candyMachines();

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
            next: twizzlers,
            fiatSkipped: [],
        });
    });

    it('buys one SN1CKERS for the recorded single-vend amount', () => {
        const { machines, twizzlers } = candyMachines();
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
        expect(plan.next).toBe(twizzlers);
    });

    it('buys nothing below every price and suggests the cheapest machine', () => {
        const { machines, twizzlers } = candyMachines();
        const plan = planPayment(machines, '0.00001', TDOGE);

        expect(plan.lines).toEqual([]);
        expect(plan.spent).toBe('0');
        expect(plan.change).toBe('0.00001');
        expect(plan.next).toBe(twizzlers);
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
        const ownership = machine({ give_ownership: 1 });
        const plan = planPayment([ownership], '4', TDOGE);

        expect(plan.lines[0].vends).toBe('1');
        expect(plan.lines[0].gets).toBe('1');
        expect(plan.spent).toBe('1');
        expect(plan.change).toBe('3');
    });

    it('spends against machines oldest first instead of cheapest first', () => {
        const newer = machine({ action_index: 20, get_amount: '1', give_tick: 'NEW' });
        const older = machine({ action_index: 10, get_amount: '2', give_tick: 'OLD' });
        const plan = planPayment([newer, older], '3', TDOGE);

        expect(plan.lines.map(({ id, vends }) => [id, vends])).toEqual([[10, '1'], [20, '1']]);
        expect(plan.spent).toBe('3');
        expect(plan.next).toBeNull();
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
        expect(plan.next).toBe(newer);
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

    it('leaves a fiat-priced machine out and reports it as skipped', () => {
        const fiat = machine({ action_index: 40, fiat_amount: '2.50' });
        const plan = planPayment([fiat], '5', TDOGE);

        expect(plan.lines).toEqual([]);
        expect(plan.spent).toBe('0');
        expect(plan.change).toBe('5');
        expect(plan.next).toBeNull();
        expect(plan.fiatSkipped).toEqual([fiat]);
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

    it('returns vend quantities beyond the safe integer range exactly', () => {
        const bulk = machine({
            get_amount: '0.00000001',
            give_escrow: '9007199254740993',
            state: { status: 'open', give_remaining: '9007199254740993' },
        });
        const plan = planPayment([bulk], '90071992.54740993', TDOGE);

        expect(plan.lines[0].vends).toBe('9007199254740993');
        expect(plan.lines[0].gets).toBe('9007199254740993');
        expect(plan.spent).toBe('90071992.54740993');
        expect(plan.change).toBe('0');
    });
});
