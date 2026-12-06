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

import { isDetailMiss, missFromError } from '../../src/pages/detailMiss.js';

describe('isDetailMiss', () => {
    it('recognizes each page-specific miss response', () => {
        expect(isDetailMiss('address', {
            status: 400,
            body: { error: 'Invalid address: x', code: 'INVALID_ADDRESS' },
        })).toBe(true);
        expect(isDetailMiss('tx', { status: 200, body: {} })).toBe(true);
        expect(isDetailMiss('tx', { status: 200, body: { actions: [] } })).toBe(true);
        expect(isDetailMiss('token', { status: 200, body: {} })).toBe(true);
        expect(isDetailMiss('token', { status: 200, body: { info: {} } })).toBe(true);
        expect(isDetailMiss('token', {
            status: 200,
            body: { info: { owner: null } },
        })).toBe(true);
    });

    it.each(['token', 'address', 'tx'])('recognizes a 404 on the %s page', (page) => {
        expect(isDetailMiss(page, { status: 404, body: {} })).toBe(true);
    });

    it('rejects successful detail responses', () => {
        expect(isDetailMiss('address', { status: 200, body: {} })).toBe(false);
        expect(isDetailMiss('tx', {
            status: 200,
            body: { actions: [{ type: 'transfer' }] },
        })).toBe(false);
        expect(isDetailMiss('token', {
            status: 200,
            body: { info: { owner: 'owner-address' } },
        })).toBe(false);
    });

    it('rejects a 400 on token and tx pages', () => {
        expect(isDetailMiss('token', { status: 400, body: {} })).toBe(false);
        expect(isDetailMiss('tx', { status: 400, body: {} })).toBe(false);
    });

    it('rejects malformed successful detail bodies', () => {
        expect(isDetailMiss('tx', { status: 200, body: { actions: null } })).toBe(false);
        expect(isDetailMiss('tx', { status: 200, body: { actions: {} } })).toBe(false);
        expect(isDetailMiss('token', { status: 200, body: { info: null } })).toBe(false);
        expect(isDetailMiss('token', { status: 200, body: { info: 'unknown' } })).toBe(false);
    });

    it.each([429, 500, 503])('rejects status %i on every detail page', (status) => {
        for (const page of ['token', 'address', 'tx']) {
            expect(isDetailMiss(page, { status, body: {} })).toBe(false);
        }
    });

    it('rejects an unknown page even when the status is 404', () => {
        expect(isDetailMiss('block', { status: 404, body: {} })).toBe(false);
    });
});

describe('missFromError', () => {
    it('recognizes a numeric error status and body', () => {
        const error = new Error('request failed');
        error.status = 400;
        error.body = { error: 'Invalid address: x', code: 'INVALID_ADDRESS' };

        expect(missFromError('address', error)).toBe(true);
    });

    it('rejects errors without a numeric status', () => {
        expect(missFromError('address', new Error('x'))).toBe(false);
        expect(missFromError('address', null)).toBe(false);
    });
});
