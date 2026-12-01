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
import { createFetchCounter } from '../helpers/fetchCounter.js';
import { checkPageLoad } from '../helpers/loadCheck.js';

const transactionUrls = [
    '/transactions',
    '/prices',
    '/status'
];
const numberedUrls = count => Array.from(
    { length: count },
    (_, index) => `/request/${index + 1}`
);

describe('checkPageLoad', () => {
    it('accepts a transaction load with three distinct requests at both sizes', () => {
        expect(checkPageLoad({
            page: 'transactions',
            expected: 3,
            small: transactionUrls,
            large: transactionUrls
        })).toEqual([]);
    });

    it('names both row counts when each has 3 requests instead of 19', () => {
        expect(checkPageLoad({
            page: 'transactions',
            expected: 19,
            small: transactionUrls,
            large: transactionUrls
        })).toEqual([
            'transactions: 3 requests at the small row count, expected 19',
            'transactions: 3 requests at the large row count, expected 19'
        ]);
    });

    it('names request growth from 10 URLs to 11', () => {
        expect(checkPageLoad({
            page: 'blocks',
            expected: null,
            small: numberedUrls(10),
            large: numberedUrls(11)
        })).toEqual([
            'blocks: request count grew from 10 to 11'
        ]);
    });

    it('names a URL read twice in the small load once with its count', () => {
        const repeated = '/repeated';

        expect(checkPageLoad({
            page: 'addresses',
            expected: 2,
            small: [repeated, repeated],
            large: numberedUrls(2)
        })).toEqual([
            `addresses: ${repeated} requested 2 times`
        ]);
    });

    it('names a URL repeated in both loads only once', () => {
        const repeated = '/repeated';

        expect(checkPageLoad({
            page: 'addresses',
            expected: 2,
            small: [repeated, repeated],
            large: [repeated, repeated]
        })).toEqual([
            `addresses: ${repeated} requested 2 times`
        ]);
    });

    it('skips an exact count when expected is null but checks growth and repeats', () => {
        const repeated = '/repeated';

        expect(checkPageLoad({
            page: 'tokens',
            expected: null,
            small: [repeated, repeated],
            large: numberedUrls(3)
        })).toEqual([
            'tokens: request count grew from 2 to 3',
            `tokens: ${repeated} requested 2 times`
        ]);
    });

    it('checks URL records produced by createFetchCounter', async () => {
        const counter = createFetchCounter(() => ({ body: { ok: true } }));

        for (const url of transactionUrls) {
            await counter.fetch(url);
        }

        expect(checkPageLoad({
            page: 'transactions',
            expected: 3,
            small: counter.urls(),
            large: counter.urls()
        })).toEqual([]);
    });

    it('throws a TypeError when large is not an array', () => {
        expect(() => checkPageLoad({
            page: 'transactions',
            expected: 3,
            small: transactionUrls,
            large: undefined
        })).toThrow(TypeError);
    });
});
