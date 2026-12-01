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
 **********************************************************************/

import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { describe, expect, it } from 'vitest';

import {
    fileCountLabel,
    publishedInfo,
} from '../../src/pages/token/publishedInfo.js';

describe('publishedInfo', () => {
    it('answers all five published values without changing the input', () => {
        const tis = {
            name: 'Velvet Duck',
            description: 'A collectible duck',
            website: 'https://example.com/duck',
            categories: [
                { type: 'art', data: 'collectible', extra: true },
                { type: 'series', data: 'birds' },
            ],
            files: [
                { title: 'Duck page', name: 'index.html', type: 'text/html', extra: true },
                { title: 'Cover', name: 'cover.png', type: 'image/png' },
            ],
        };
        const before = structuredClone(tis);

        expect(publishedInfo(tis)).toEqual({
            name: 'Velvet Duck',
            description: 'A collectible duck',
            website: {
                text: 'https://example.com/duck',
                href: 'https://example.com/duck',
            },
            categories: [
                { type: 'art', data: 'collectible' },
                { type: 'series', data: 'birds' },
            ],
            files: [
                { title: 'Duck page', name: 'index.html', type: 'text/html' },
                { title: 'Cover', name: 'cover.png', type: 'image/png' },
            ],
        });
        expect(tis).toEqual(before);
    });

    it('keeps an HTTPS website as link text and href', () => {
        expect(publishedInfo({ website: 'https://example.com/x' }).website).toEqual({
            text: 'https://example.com/x',
            href: 'https://example.com/x',
        });
    });

    it.each([
        'javascript:alert(1)',
        'data:text/html,x',
        'http://example.com',
    ])('keeps refused website %j as text without an href', (website) => {
        expect(publishedInfo({ website }).website).toEqual({
            text: website,
            href: null,
        });
    });

    it('keeps a file path website only when the injected test accepts it', () => {
        const website = '/TDOGE/files/7/raw';

        expect(publishedInfo({ website }, () => false).website).toEqual({
            text: website,
            href: null,
        });
        expect(publishedInfo({ website }, (value) => value === website).website).toEqual({
            text: website,
            href: website,
        });
    });

    it('uses a file name when its title is absent or empty', () => {
        expect(publishedInfo({
            files: [
                { name: 'one.png', type: 'image/png' },
                { title: '', name: 'two.mp3', type: 'audio/mpeg' },
            ],
        }).files).toEqual([
            { title: 'one.png', name: 'one.png', type: 'image/png' },
            { title: 'two.mp3', name: 'two.mp3', type: 'audio/mpeg' },
        ]);
    });

    it('drops a category whose data is not a string', () => {
        expect(publishedInfo({
            categories: [
                { type: 'art', data: 'digital' },
                { type: 'edition', data: 7 },
            ],
        }).categories).toEqual([
            { type: 'art', data: 'digital' },
        ]);
    });

    it('answers the empty shape for null', () => {
        expect(publishedInfo(null)).toEqual({
            name: '',
            description: null,
            website: null,
            categories: [],
            files: [],
        });
    });

    it('does not embed frozen endpoint paths', () => {
        const source = readFileSync(
            resolve(process.cwd(), 'web/src/pages/token/publishedInfo.js'),
            'utf8',
        );

        expect(source).not.toContain('/api/');
        expect(source).not.toContain('/icon/');
        expect(source).not.toContain('/relay');
    });
});

describe('fileCountLabel', () => {
    it.each([
        { tis: {}, expected: { count: 0, unit: 'files' } },
        { tis: { files: [{}] }, expected: { count: 1, unit: 'file' } },
        { tis: { files: [{}, {}, {}] }, expected: { count: 3, unit: 'files' } },
    ])('answers $expected.count $expected.unit', ({ tis, expected }) => {
        expect(fileCountLabel(tis)).toEqual(expected);
    });
});
