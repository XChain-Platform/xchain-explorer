// Copyright (c) 2025-2026 Dankest, LLC
// SPDX-License-Identifier: AGPL-3.0-or-later

import { describe, expect, it } from 'vitest';

import { actionDetails } from '../../src/actions/details/index.js';

function segmentText(segment) {
    if (Object.hasOwn(segment, 'text')) return String(segment.text ?? '');
    if (Object.hasOwn(segment, 'amount')) {
        return [segment.amount, segment.tick].filter(value => value !== null && value !== undefined && value !== '').join(' ');
    }
    if (Object.hasOwn(segment, 'address')) return String(segment.address ?? '');
    if (Object.hasOwn(segment, 'action_index')) return String(segment.action_index ?? '');
    if (Object.hasOwn(segment, 'badge')) return ` [${String(segment.badge ?? '')}]`;
    return '';
}

function rowText(action, info) {
    return `${actionDetails(action, info, 'TBTC').map(segmentText).join('')} | ${info.status}`;
}

const cases = [
    ['SEND', {
        action: 'SEND', source: 'sender', status: 'valid', tick: 'XCHAIN',
        amount: '27542169.20887818', destination: 'recipient-0',
        leg_count: 8050, leg_total: '27542169.20887818', mixed_tokens: false,
        sends: Array.from({ length: 8050 }, (_, index) => ({
            destination: `recipient-${index}`, tick: 'XCHAIN', amount: index === 0 ? '27542169.20887818' : '0', status: 'valid',
        })),
    }, {
        action: 'SEND', source: 'sender', status: 'valid', tick: 'XCHAIN', amount: '27542169.20887818',
        destination: 'recipient-0', leg_count: 8050, leg_total: '27542169.20887818', mixed_tokens: false,
        sends: [],
    }],
    ['AIRDROP', {
        action: 'AIRDROP', status: 'valid', tick: 'TOK', amount: '30', list_action_index: 41,
        leg_count: 2, leg_total: '30', mixed_tokens: false,
        airdrops: [{ tick: 'TOK', amount: '10' }, { tick: 'TOK', amount: '20' }],
    }, {
        action: 'AIRDROP', status: 'valid', tick: 'TOK', amount: '30', list_action_index: 41,
        leg_count: 2, leg_total: '30', mixed_tokens: false,
    }],
    ['DIVIDEND', {
        action: 'DIVIDEND', status: 'valid', tick: 'HOLD', dividend_tick: 'PAY', amount: '0.125', memo: 'full only',
    }, {
        action: 'DIVIDEND', status: 'valid', tick: 'HOLD', dividend_tick: 'PAY', amount: '0.125',
    }],
    ['SWEEP', {
        action: 'SWEEP', status: 'valid', source: 'from', destination: 'to', issues: [{ tick: 'A' }],
    }, {
        action: 'SWEEP', status: 'valid', source: 'from', destination: 'to',
    }],
    ['ORDER', {
        action: 'ORDER', status: 'valid', give_tick: 'GIVE', give_amount: '12', get_tick: 'GET', get_amount: '34', state: { give_remaining: '4' },
    }, {
        action: 'ORDER', status: 'valid', give_tick: 'GIVE', give_amount: '12', get_tick: 'GET', get_amount: '34',
    }],
    ['SWAP', {
        action: 'SWAP', status: 'valid', give_tick: 'GIVE', give_amount: '5', get_coin: 'BTC', get_amount: '0.1', state: { status: 'open' },
    }, {
        action: 'SWAP', status: 'valid', give_tick: 'GIVE', give_amount: '5', get_coin: 'BTC', get_amount: '0.1',
    }],
    ['ISSUE', {
        action: 'ISSUE', status: 'valid', tick: 'NEW', description: 'full only', max_supply: '1000000',
    }, {
        action: 'ISSUE', status: 'valid', tick: 'NEW',
    }],
    ['BATCH', {
        action: 'BATCH', status: 'valid', member_count: 3,
        actions: [{ action: 'SEND' }, { action: 'ISSUE' }, { action: 'SWEEP' }],
    }, {
        action: 'BATCH', status: 'valid', member_count: 3,
    }],
    ['EXECUTE', {
        action: 'EXECUTE', status: 'valid', method_name: 'withdraw', contract_index: 563, emissions: [{ emitted_action: 'SEND' }],
    }, {
        action: 'EXECUTE', status: 'valid', method_name: 'withdraw', contract_index: 563,
    }],
];

describe('compact action row text parity', () => {
    it.each(cases)('%s summary reads exactly like the full answer', (action, full, summary) => {
        expect(rowText(action, summary)).toBe(rowText(action, full));
    });
});
