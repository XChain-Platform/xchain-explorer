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

import { describe, expect, it, vi } from 'vitest';

import { legacyJsonToTis } from '../../src/tis/legacyTis.js';
import { loadTis } from '../../src/tis/loadTis.js';

const DESCRIPTION = 'https://example.test/token.json';
const TIS = {
    name: 'Example token',
    description: 'Published information',
};

function metadataReader(body = TIS, status = 200) {
    return vi.fn().mockResolvedValue({ status, text: JSON.stringify(body) });
}

describe('loadTis', () => {
    it('returns none without reading when the description has no metadata URL', async () => {
        const readMetadata = metadataReader();

        await expect(loadTis('on-chain description', {
            coin: 'TBTC',
            tick: 'EXAMPLE',
            readMetadata,
        })).resolves.toEqual({ state: 'none', tis: null, pinned: false });
        expect(readMetadata).not.toHaveBeenCalled();
    });

    it('reads an HTTPS JSON description once with its URL, coin, and tick', async () => {
        const readMetadata = metadataReader();

        await expect(loadTis(DESCRIPTION, {
            coin: 'TDOGE',
            tick: 'EXAMPLE',
            readMetadata,
        })).resolves.toEqual({ state: 'ok', tis: TIS, pinned: false });
        expect(readMetadata).toHaveBeenCalledTimes(1);
        expect(readMetadata).toHaveBeenCalledWith({
            url: DESCRIPTION,
            coin: 'TDOGE',
            tick: 'EXAMPLE',
        });
    });

    it('reports whether the description carries a 64-hex pin', async () => {
        const hash = 'a1'.repeat(32);
        const pinnedRead = metadataReader();
        const unpinnedRead = metadataReader();

        const pinned = await loadTis(`${DESCRIPTION};${hash}`, {
            coin: 'TBTC', tick: 'PINNED', readMetadata: pinnedRead,
        });
        const unpinned = await loadTis(DESCRIPTION, {
            coin: 'TBTC', tick: 'OPEN', readMetadata: unpinnedRead,
        });

        expect(pinned.pinned).toBe(true);
        expect(unpinned.pinned).toBe(false);
        expect(pinnedRead).toHaveBeenCalledWith({
            url: DESCRIPTION,
            coin: 'TBTC',
            tick: 'PINNED',
        });
    });

    it('converts a legacy metadata object', async () => {
        const legacy = {
            name: 'Legacy token',
            icon: 'https://example.test/icon.png',
            category: 'collectible',
        };

        const loaded = await loadTis(DESCRIPTION, {
            coin: 'TLTC',
            tick: 'LEGACY',
            readMetadata: metadataReader(legacy),
        });

        expect(loaded).toEqual({
            state: 'ok',
            tis: legacyJsonToTis(legacy),
            pinned: false,
        });
    });

    it('resolves media data references through the caller raw path builder', async () => {
        const rawPath = vi.fn((coin, index) => `/raw/${coin}/${index}`);
        const tis = { images: [{ type: 'large', data_ref: 'action:DOGE:7' }] };

        const loaded = await loadTis(DESCRIPTION, {
            coin: 'TBTC',
            tick: 'MEDIA',
            readMetadata: metadataReader(tis),
            rawPath,
        });

        expect(loaded.tis.images[0].data).toBe('/raw/TDOGE/7');
        expect(rawPath).toHaveBeenCalledWith('TDOGE', '7');
    });

    it('returns unverified for the relay pinned-hash refusal', async () => {
        const readMetadata = metadataReader({ code: 'RELAY_HASH_MISMATCH' }, 502);
        const hash = 'ab'.repeat(32);

        await expect(loadTis(`${DESCRIPTION};${hash}`, {
            coin: 'TBTC', tick: 'BADPIN', readMetadata,
        })).resolves.toEqual({ state: 'unverified', tis: null, pinned: true });
    });

    it('returns error for a non-success status', async () => {
        await expect(loadTis(DESCRIPTION, {
            coin: 'TBTC', tick: 'MISSING', readMetadata: metadataReader(TIS, 404),
        })).resolves.toEqual({ state: 'error', tis: null, pinned: false });
    });

    it('returns error when the metadata read rejects', async () => {
        const readMetadata = vi.fn().mockRejectedValue(new Error('network unavailable'));

        await expect(loadTis(DESCRIPTION, {
            coin: 'TBTC', tick: 'OFFLINE', readMetadata,
        })).resolves.toEqual({ state: 'error', tis: null, pinned: false });
    });

    it('returns error for a non-JSON body', async () => {
        const readMetadata = vi.fn().mockResolvedValue({ status: 200, text: '<html>' });

        await expect(loadTis(DESCRIPTION, {
            coin: 'TBTC', tick: 'BROKEN', readMetadata,
        })).resolves.toEqual({ state: 'error', tis: null, pinned: false });
    });

    it('returns error when the JSON body is an array', async () => {
        await expect(loadTis(DESCRIPTION, {
            coin: 'TBTC', tick: 'ARRAY', readMetadata: metadataReader([]),
        })).resolves.toEqual({ state: 'error', tis: null, pinned: false });
    });

    it('does not reject when a caller-provided URL builder throws', async () => {
        const readMetadata = metadataReader();
        const rawPath = vi.fn(() => {
            throw new Error('invalid raw path');
        });

        await expect(loadTis('action:7', {
            coin: 'TBTC', tick: 'BUILDER', readMetadata, rawPath,
        })).resolves.toEqual({ state: 'error', tis: null, pinned: false });
        expect(readMetadata).not.toHaveBeenCalled();
    });
});
