// Copyright © 2025-2026 Dankest, LLC
// SPDX-License-Identifier: AGPL-3.0-or-later

import { describe, expect, it } from 'vitest';

import { sendRows } from '../../src/lists/sendRows.js';

function leg(overrides = {}) {
    return {
        action_index: '7',
        amount: '2',
        destination: 'recipient',
        leg_total: '6',
        legs_total: '3',
        mixed_tokens: 0,
        source: 'sender',
        tick: 'TOK',
        ...overrides,
    };
}

describe('send list rows', () => {
    it('keeps one-recipient sends as their address and amount', () => {
        const row = leg({ leg_total: '2', legs_total: '1' });
        expect(sendRows([row], 'sender')).toEqual([row]);
    });

    it('makes one sender row with the full amount and server recipient count', () => {
        const rows = [leg(), leg({ destination: 'recipient-2' })];
        expect(sendRows(rows, 'sender')).toEqual([{
            ...rows[0],
            _send_recipient_count: 3,
            amount: '6',
            destination: null,
        }]);
    });

    it('counts repeated entries to the same address as separate recipients', () => {
        const rows = [leg(), leg()];
        expect(sendRows(rows, 'sender')[0]._send_recipient_count).toBe(3);
    });

    it('does not add mixed token amounts', () => {
        const rows = [leg({ mixed_tokens: 1, leg_total: null }), leg({ tick: 'OTHER' })];
        expect(sendRows(rows)[0]).toMatchObject({
            _send_recipient_count: 3,
            amount: null,
            destination: null,
            tick: null,
        });
    });

    it('keeps the receiver destination and only its received total', () => {
        const rows = [leg(), leg({ amount: '4' })];
        expect(sendRows(rows, 'recipient')).toEqual([{ ...rows[0], amount: '6' }]);
        expect(sendRows(rows, 'recipient')[0]._send_recipient_count).toBeUndefined();
    });
});
