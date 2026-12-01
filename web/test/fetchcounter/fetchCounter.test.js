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

const answer = () => ({ body: { ok: true } });

describe('createFetchCounter', () => {
    it('counts three fetches and records their URLs in order', async () => {
        const counter = createFetchCounter(answer);
        const requestedUrls = [
            'https://example.test/first',
            'https://example.test/second',
            'https://example.test/third'
        ];

        for (const url of requestedUrls) {
            await counter.fetch(url);
        }

        expect(counter.count()).toBe(3);
        expect(counter.urls()).toEqual(requestedUrls);
    });

    it('records a Request by its URL', async () => {
        const counter = createFetchCounter(answer);
        const request = new Request('https://example.test/from-request');

        await counter.fetch(request);

        expect(counter.urls()).toEqual(['https://example.test/from-request']);
    });

    it('turns a plain answer into a JSON Response with its status', async () => {
        const counter = createFetchCounter(() => ({
            status: 201,
            body: { created: true }
        }));

        const response = await counter.fetch('https://example.test/plain');

        expect(response.status).toBe(201);
        expect(response.headers.get('content-type')).toBe('application/json');
        await expect(response.json()).resolves.toEqual({ created: true });
    });

    it('passes a Response through unchanged', async () => {
        const original = new Response('accepted', { status: 202 });
        const counter = createFetchCounter(() => original);

        const response = await counter.fetch('https://example.test/response');

        expect(response).toBe(original);
    });

    it('lists each repeated URL once in first-seen order', async () => {
        const counter = createFetchCounter(answer);
        const first = 'https://example.test/first-seen';
        const second = 'https://example.test/second-seen';

        for (const url of [first, second, second, first, first]) {
            await counter.fetch(url);
        }

        expect(counter.repeats()).toEqual([first, second]);
    });

    it('returns no repeats when every URL differs', async () => {
        const counter = createFetchCounter(answer);

        await counter.fetch('https://example.test/one');
        await counter.fetch('https://example.test/two');

        expect(counter.repeats()).toEqual([]);
    });

    it('reset empties the request record', async () => {
        const counter = createFetchCounter(answer);

        await counter.fetch('https://example.test/before-reset');
        counter.reset();

        expect(counter.count()).toBe(0);
        expect(counter.urls()).toEqual([]);
        expect(counter.repeats()).toEqual([]);
    });

    it('rejects an unanswered URL with that URL in the message', async () => {
        const counter = createFetchCounter(() => undefined);
        const url = 'https://example.test/unanswered';

        await expect(counter.fetch(url)).rejects.toThrow(url);
    });

    it('rejects a responder error with the URL in the message', async () => {
        const counter = createFetchCounter(() => {
            throw new Error('responder failure');
        });
        const url = 'https://example.test/thrown';

        await expect(counter.fetch(url)).rejects.toThrow(url);
    });
});
