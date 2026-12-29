// @vitest-environment node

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
import { createRequire } from 'node:module';
import { describe, expect, it, vi } from 'vitest';

import { expectedHash, isLinkedDescription, JSON_PATTERN, metadataUrl } from '../../src/tis/metadataUrl.js';

const require = createRequire(import.meta.url);
const {
    tokenInfo_expectedHash: legacyExpectedHash,
    tokenInfo_jsonPattern: legacyJsonPattern,
    tokenInfo_metadataUrl: legacyMetadataUrl,
} = require('../../../src/content/js/xchain/token_info.js');

const HASH = 'ABCDEF0123456789'.repeat(4);
describe('description display classification', () => {
    it.each([
        'https://example.com is our site, come and visit',
        'ar: the noble gas',
        'https://example.test/token.json is our site',
        'ipfs://cid is our file',
        'ord:AQID is our inscription',
    ])('keeps sentences visible: %s', (description) => {
        expect(isLinkedDescription(description)).toBe(false);
    });

    it.each([
        'https://example.test/image.png',
        ' HTTPS://example.test/movie.mp4 ',
        'action:7',
        'action:DOGE:7',
        'ar:document',
        'ipfs://cid',
        'ord:AQID',
        `https://example.test/token.json;${HASH}`,
        `https://arweave.net/document/x.json;${HASH}`,
        'https://example.test/token.json;official parts',
        'https://arweave.net/document;official parts',
    ])('keeps links and metadata suffixes hidden: %s', (description) => {
        expect(isLinkedDescription(description)).toBe(true);
    });
});

const parityDescriptions = [
    'https://example.test/token.json',
    `https://example.test/token.json;${HASH}`,
    'http://example.test/token.json',
    'HTTPS://example.test/token.JSON',
    `https://arweave.net/document-id/x.json;${HASH}`,
    'https://arweave.net/document-id;short',
    'ar:document-id',
    'ipfs:cid-value',
    'ipfs://cid-value',
    'plain text',
    '',
    '  https://example.test/token.json  ',
    null,
];

describe('metadata URL legacy parity', () => {
    it.each(parityDescriptions)('matches the old rule for %j', (description) => {
        expect(metadataUrl(description)).toBe(legacyMetadataUrl(description) || null);
        expect(expectedHash(description)).toBe(legacyExpectedHash(description));
    });

    it('exports the legacy JSON pattern', () => {
        const legacyPattern = legacyJsonPattern();
        expect(JSON_PATTERN.source).toBe(legacyPattern.source);
        expect(JSON_PATTERN.flags).toBe(legacyPattern.flags);
    });
});

describe('metadata URL caller-provided builders', () => {
    it('resolves same-chain and sibling-chain action references', () => {
        const rawPath = vi.fn((coin, index) => `${coin ?? 'same'}:${index}`);

        expect(metadataUrl('action:7', { rawPath })).toBe('same:7');
        expect(metadataUrl('action:ltc:7', { rawPath })).toBe('LTC:7');
        expect(rawPath.mock.calls).toEqual([[null, '7'], ['LTC', '7']]);
    });

    it('returns null for an action reference without a builder', () => {
        expect(metadataUrl('action:7')).toBeNull();
    });

    it('passes a 64-character inscription hash through unchanged', () => {
        const ordUrl = vi.fn((hash) => `inscription:${hash}`);
        const hash = 'a'.repeat(64);

        expect(metadataUrl(`ord:${hash}`, { ordUrl })).toBe(`inscription:${hash}`);
        expect(ordUrl).toHaveBeenCalledWith(hash);
    });

    it('decodes a base64 inscription hash to hex', () => {
        const ordUrl = vi.fn((hash) => `inscription:${hash}`);

        expect(metadataUrl('ord:AQID', { ordUrl })).toBe('inscription:010203');
        expect(ordUrl).toHaveBeenCalledWith('010203');
    });

    it('returns null for an inscription reference without a builder', () => {
        expect(metadataUrl(`ord:${'a'.repeat(64)}`)).toBeNull();
    });

    it('contains none of the frozen server paths', () => {
        const source = readFileSync(new URL('../../src/tis/metadataUrl.js', import.meta.url), 'utf8');
        const forbidden = ['/a' + 'pi/', '/i' + 'con/', '/r' + 'elay'];

        for (const value of forbidden) expect(source).not.toContain(value);
    });
});
