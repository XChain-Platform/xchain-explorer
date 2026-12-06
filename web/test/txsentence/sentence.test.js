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
import { sentenceParts } from '../../src/pages/tx/sentence.js';

function joined(parts) {
    return parts.map((part) => (
        part.kind === 'amount' ? `${part.amount} ${part.tick}` : part.value
    )).join('');
}

describe('sentenceParts', () => {
    it('describes an EXECUTE with one send', () => {
        const parts = sentenceParts({
            action: 'EXECUTE',
            caller: 'alice',
            method: 'swap',
            contractName: 'Vault',
            contractVersion: '2.1',
            sends: [{ amount: '1', tick: 'BTC', destination: 'bob' }]
        });

        expect(joined(parts)).toBe(
            'alice called swap on Vault 2.1, which sent 1 BTC to bob'
        );
    });

    it('describes an EXECUTE with three sends', () => {
        const parts = sentenceParts({
            action: 'EXECUTE',
            caller: 'alice',
            method: 'swap',
            contractName: 'Vault',
            contractVersion: '2.1',
            sends: [
                { amount: '1', tick: 'BTC', destination: 'bob' },
                { amount: '2', tick: 'LTC', destination: 'carol' },
                { amount: '3', tick: 'DOGE', destination: 'dave' }
            ]
        });

        expect(joined(parts)).toBe(
            'alice called swap on Vault 2.1, which sent 1 BTC to bob, 2 LTC to carol and 3 DOGE to dave'
        );
    });

    it('ends an EXECUTE without sends after the contract', () => {
        const parts = sentenceParts({
            action: 'EXECUTE',
            caller: 'alice',
            method: 'inspect',
            contractName: 'Vault',
            contractVersion: '',
            sends: []
        });

        expect(joined(parts)).toBe('alice called inspect on Vault');
    });

    it('describes a SEND', () => {
        const parts = sentenceParts({
            action: 'SEND',
            source: 'alice',
            amount: '4.5',
            tick: 'BTC',
            destination: 'bob'
        });

        expect(joined(parts)).toBe('alice sent 4.5 BTC to bob');
    });

    it('matches a lower-case send', () => {
        const parts = sentenceParts({
            action: 'send',
            source: 'alice',
            amount: '7',
            tick: 'DOGE',
            destination: 'bob'
        });

        expect(joined(parts)).toBe('alice sent 7 DOGE to bob');
    });

    it('describes a MINT', () => {
        const parts = sentenceParts({
            action: 'MINT',
            source: 'alice',
            amount: '10',
            tick: 'TOKEN'
        });

        expect(joined(parts)).toBe('alice minted 10 TOKEN');
    });

    it('describes an ISSUE', () => {
        const parts = sentenceParts({
            action: 'ISSUE',
            source: 'alice',
            tick: 'TOKEN'
        });

        expect(joined(parts)).toBe('alice issued TOKEN');
    });

    it('uses the generic form for another action', () => {
        const parts = sentenceParts({ action: 'DESTROY', source: 'alice' });

        expect(joined(parts)).toBe('alice made a DESTROY action');
    });

    it('uses the generic form for an EXECUTE without a method', () => {
        const parts = sentenceParts({
            action: 'execute',
            source: 'alice',
            caller: 'bob',
            method: ''
        });

        expect(joined(parts)).toBe('alice made a EXECUTE action');
    });

    it('returns no parts for a missing primary action', () => {
        expect(sentenceParts(null)).toEqual([]);
    });
});
