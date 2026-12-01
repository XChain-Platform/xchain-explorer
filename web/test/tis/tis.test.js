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

import { createRequire } from 'node:module';
import vm from 'node:vm';
import { describe, expect, it, vi } from 'vitest';

import { resolveTisDataRefs } from '../../src/tis/dataRefs.js';
import { legacyJsonToTis } from '../../src/tis/legacyTis.js';
import { createMetadataReader, hashMatches, loadTis } from '../../src/tis/loadTis.js';
import { expectedHash, metadataUrl } from '../../src/tis/metadataUrl.js';
import { safeUrl } from '../../src/tis/safeUrl.js';
import {
    buildSandboxedContentDoc,
    customContentHeightToApply,
    FRAME_SANDBOX,
    heightFromMessage,
} from '../../src/tis/sandboxDoc.js';

const require = createRequire(import.meta.url);
const legacyInfo = require('../../../src/content/js/xchain/token_info.js');
const { clientSource } = require('../../../test/helpers/content-source.js');
const { extractFn } = require('../../../test/helpers/source_slice.js');
const client = clientSource();

function legacyContext(functions, extras = {}) {
    const context = vm.createContext({ XC: { coin: 'TDOGE', debug: false }, isFinite, ...extras });
    const source = functions.map((name) => extractFn(client, name, 'client source')).join('\n');
    vm.runInContext(source, context);
    return context;
}

const legacyTis = legacyContext([
    'isNull',
    'stripHtml',
    'tokenLegacy_isLegacy',
    'tokenLegacy_mapDetails',
    'tokenLegacy_mapMedia',
    'tokenLegacy_addDescriptionUrls',
    'tokenLegacy_finalize',
    'legacyJsonToXChainTIS',
]);
const legacyMedia = legacyContext([
    'isNull',
    'parseNetworkCoin',
    'networkCoin',
    'actionRefToRawPath',
    'resolveTisDataRefs',
    'buildSandboxedContentDoc',
    'customContentHeightToApply',
], {
    CUSTOM_CONTENT_MIN_HEIGHT: 50,
    CUSTOM_CONTENT_MAX_HEIGHT: 20000,
    CUSTOM_CONTENT_MAX_RESIZES: 25,
});

const HASH = 'ab'.repeat(32);
const descriptions = [
    'https://example.test/token.json',
    `https://example.test/token.json;${HASH}`,
    'http://example.test/token.json',
    'HTTPS://example.test/token.JSON',
    `https://arweave.net/document/x.json;${HASH}`,
    'https://arweave.net/document;short',
    'ar:document',
    'ipfs:cid',
    'ipfs://cid',
    'plain description',
    '',
    '  https://example.test/token.json  ',
    null,
];
const tisObjects = [
    { icon: 'ipfs://icon', category: 'collectible', description: '<b>Legacy</b>' },
    { image_large: 'https://example.test/large.png', audio: 'https://example.test/a.mp3' },
    { html: '<p>app</p>', contact_email1: 'artist@example.test' },
    {},
    null,
];
const rawPath = (coin, index) => `/${coin}/api/file/${index}/raw`;

describe('legacy parity', () => {
    it.each(descriptions)('matches metadata rules for %j', (description) => {
        expect(metadataUrl(description)).toBe(legacyInfo.tokenInfo_metadataUrl(description) || null);
        expect(expectedHash(description)).toBe(legacyInfo.tokenInfo_expectedHash(description));
    });

    it.each(tisObjects)('matches legacy conversion for %#', (input) => {
        const oldInput = input === null ? null : structuredClone(input);
        const newInput = input === null ? null : structuredClone(input);
        const oldValue = legacyTis.legacyJsonToXChainTIS(oldInput);
        expect(legacyJsonToTis(newInput)).toEqual(JSON.parse(JSON.stringify(oldValue)));
    });

    it('matches legacy data reference resolution', () => {
        const tis = {
            images: [{ data_ref: ' action:9 ' }],
            audio: [{ data_ref: 'action:LTC:12' }],
            video: [{ data: 'https://example.test/v.mp4' }],
            files: [{ data_ref: 'not-a-ref' }],
        };
        const oldValue = legacyMedia.resolveTisDataRefs(structuredClone(tis));
        const newValue = resolveTisDataRefs(tis, { pageCoin: 'TDOGE', rawPath });
        expect(newValue).toEqual(JSON.parse(JSON.stringify(oldValue)));
    });

    it('matches the sandbox document and height limiter', () => {
        expect(buildSandboxedContentDoc('<p>x</p>'))
            .toBe(legacyMedia.buildSandboxedContentDoc('<p>x</p>'));
        const oldState = { height: null, applied: 0 };
        const newState = { height: null, applied: 0 };
        const reports = [40, 300, 300.4, 301, 25000, NaN, '90'];
        const oldValues = reports.map((value) => legacyMedia.customContentHeightToApply(oldState, value));
        const newValues = reports.map((value) => customContentHeightToApply(newState, value));
        expect(newValues).toEqual(oldValues);
        expect(newState).toEqual(oldState);
    });
});

describe('URL and sandbox safety', () => {
    it.each([
        'javascript:alert(1)',
        'data:text/html,<script>alert(1)</script>',
        'http://example.test/file',
    ])('refuses %s', (value) => {
        expect(safeUrl(value, () => true)).toBeNull();
    });

    it('keeps HTTPS and only approved same-origin file paths', () => {
        expect(safeUrl(' HTTPS://Example.test/x ')).toBe('https://example.test/x');
        expect(safeUrl('/TDOGE/api/file/7/raw', (value) => value === rawPath('TDOGE', '7')))
            .toBe('/TDOGE/api/file/7/raw');
        expect(safeUrl('/TDOGE/api/file/8/raw', () => false)).toBeNull();
    });

    it('keeps the frame opaque and accepts messages only from that frame', () => {
        const frameWindow = {};
        expect(FRAME_SANDBOX).not.toContain('allow-same-origin');
        expect(heightFromMessage({ source: {}, data: { type: 'xchain-iframe-height', height: 80 } }, frameWindow))
            .toBeNull();
        expect(heightFromMessage({ source: frameWindow, data: { type: 'other', height: 80 } }, frameWindow))
            .toBeNull();
        expect(heightFromMessage({ source: frameWindow, data: { type: 'xchain-iframe-height', height: 80 } }, frameWindow))
            .toBe(80);
    });
});

describe('TIS loading', () => {
    it('routes remote metadata through the relay URL from the API client', async () => {
        const clientApi = { url: vi.fn(() => '/relay?encoded') };
        const response = { status: 200, text: vi.fn().mockResolvedValue('{"name":"Token"}') };
        const fetch = vi.fn().mockResolvedValue(response);
        const read = createMetadataReader({ client: clientApi, fetch });

        await expect(read({ url: 'https://example.test/token.json', coin: 'TBTC', tick: 'TKN' }))
            .resolves.toEqual({ status: 200, text: '{"name":"Token"}' });
        expect(clientApi.url).toHaveBeenCalledWith('relay', {}, {
            url: 'https://example.test/token.json', coin: 'TBTC', tick: 'TKN',
        });
        expect(fetch.mock.calls[0][0]).toBe('/relay?encoded');
        expect(fetch.mock.calls[0][0]).not.toBe('https://example.test/token.json');
    });

    it('checks a pinned body with SubtleCrypto and fails closed', async () => {
        const body = '{"name":"Pinned"}';
        const digest = await globalThis.crypto.subtle.digest(
            'SHA-256',
            new TextEncoder().encode(body),
        );
        const hash = Array.from(new Uint8Array(digest), (byte) => byte.toString(16).padStart(2, '0')).join('');
        expect(await hashMatches(body, hash)).toBe(true);
        expect(await hashMatches(`${body} `, hash)).toBe(false);
        expect(await hashMatches(body, hash, null)).toBe(false);
    });

    it('loads, converts, and resolves a verified document', async () => {
        const body = '{"icon":"https://example.test/icon.png","images":[{"data_ref":"action:7"}]}';
        const digest = await globalThis.crypto.subtle.digest('SHA-256', new TextEncoder().encode(body));
        const hash = Array.from(new Uint8Array(digest), (byte) => byte.toString(16).padStart(2, '0')).join('');
        const readMetadata = vi.fn().mockResolvedValue({ status: 200, text: body });

        const loaded = await loadTis(`https://example.test/token.json;${hash}`, {
            coin: 'TDOGE', tick: 'TKN', readMetadata, rawPath,
        });
        expect(loaded.state).toBe('ok');
        expect(loaded.pinned).toBe(true);
        expect(loaded.tis.images[0].data).toBe('/TDOGE/api/file/7/raw');
    });

    it('returns unverified for a local or relay hash mismatch', async () => {
        const description = `https://example.test/token.json;${'00'.repeat(32)}`;
        const local = await loadTis(description, {
            coin: 'TBTC', tick: 'TKN',
            readMetadata: vi.fn().mockResolvedValue({ status: 200, text: '{"name":"changed"}' }),
        });
        const relay = await loadTis(description, {
            coin: 'TBTC', tick: 'TKN',
            readMetadata: vi.fn().mockResolvedValue({
                status: 502, text: '{"code":"RELAY_HASH_MISMATCH"}',
            }),
        });
        expect(local).toEqual({ state: 'unverified', tis: null, pinned: true });
        expect(relay).toEqual({ state: 'unverified', tis: null, pinned: true });
    });
});
