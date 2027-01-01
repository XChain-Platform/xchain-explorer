// @vitest-environment node

import { describe, expect, it, vi } from 'vitest';
import { createMetadataReader, loadTis, readBoundedText } from '../../src/tis/loadTis.js';
import { legacyJsonToTis } from '../../src/tis/legacyTis.js';
import { metadataUrl } from '../../src/tis/metadataUrl.js';

const MAX_BYTES = 2 * 1024 * 1024;
const load = (body, options = {}) => loadTis('https://example.test/token.json', {
    readMetadata: async () => ({ status: 200, text: JSON.stringify(body) }),
    ...options,
});

describe('token file bounds', () => {
    it.each(['a', '界'])('rejects oversized %s text from an injected reader', async (character) => {
        const result = await load({ description: character.repeat(MAX_BYTES / 2 + 1) + 'a'.repeat(MAX_BYTES / 2) });
        expect(result.state).toBe('error');
        expect(result.tis).toBeNull();
    });

    it('accepts a document exactly at the byte limit', async () => {
        const overhead = JSON.stringify({ description: '' }).length;
        const result = await load({ description: 'a'.repeat(MAX_BYTES - overhead) });
        expect(result.state).toBe('ok');
    });

    it('cancels a stream before consuming the rest of an oversized response', async () => {
        const cancel = vi.fn();
        const read = vi.fn()
            .mockResolvedValueOnce({ done: false, value: new Uint8Array(MAX_BYTES) })
            .mockResolvedValueOnce({ done: false, value: new Uint8Array(1) })
            .mockResolvedValue({ done: true });
        const reader = { read, cancel, releaseLock: vi.fn() };
        const response = { status: 200, body: { getReader: () => reader }, text: vi.fn() };
        const readMetadata = createMetadataReader({ fetch: async () => response });
        const result = await loadTis('action:7', { rawPath: () => '/files/7/raw', readMetadata });
        expect(result.state).toBe('error');
        expect(read).toHaveBeenCalledTimes(2);
        expect(cancel).toHaveBeenCalledOnce();
        expect(response.text).not.toHaveBeenCalled();
        expect(reader.releaseLock).toHaveBeenCalledOnce();
    });

    it('refuses an oversized advertised length before reading its body', async () => {
        const cancel = vi.fn();
        const text = vi.fn().mockResolvedValue('{}');
        const response = { status: 200, headers: new Headers({ 'content-length': MAX_BYTES + 1 }), body: { cancel }, text };
        const readMetadata = createMetadataReader({ fetch: async () => response });
        const result = await loadTis('action:7', { rawPath: () => '/files/7/raw', readMetadata });
        expect(result.state).toBe('error');
        expect(text).not.toHaveBeenCalled();
        expect(cancel).toHaveBeenCalledOnce();
    });

    it('decodes UTF-8 characters split between response chunks', async () => {
        const text = '{"name":"界 🌍"}';
        const bytes = new TextEncoder().encode(text);
        const stream = new ReadableStream({ start(controller) {
            for (let index = 0; index < bytes.length; index += 1) controller.enqueue(bytes.slice(index, index + 1));
            controller.close();
        } });
        await expect(readBoundedText(new Response(stream))).resolves.toBe(text);
    });

    it('enforces the actual bytes despite an understated content length', async () => {
        const response = new Response('a'.repeat(MAX_BYTES + 1), { headers: { 'content-length': '1' } });
        await expect(readBoundedText(response)).rejects.toThrow(/limit/);
    });

    it('keeps deeply nested unknown legacy fields from breaking conversion', async () => {
        const text = `{"asset":"Example","name":"Visible","unknown":${'['.repeat(10000)}0${']'.repeat(10000)}}`;
        const result = await loadTis('https://example.test/token.json', {
            readMetadata: async () => ({ status: 200, text }),
        });
        expect(result.state).toBe('ok');
        expect(result.tis.name).toBe('Visible');
    });

    it('does not coerce malformed nested legacy media fields', async () => {
        const invalid = { toString: 1, valueOf: 1 };
        const result = await load({ asset: 'Example', images: [{ data: invalid }], audio: [invalid], video: [invalid] });
        expect(result.state).toBe('ok');
    });

    it.each([false, true])('caps lists before resolving references, legacy=%s', async (legacy) => {
        const entry = { name: 'Media', data_ref: 'action:7' };
        const rawPath = vi.fn(() => '/files/7/raw');
        const body = {
            ...(legacy ? { asset: 'Example' } : {}),
            files: Array(300).fill(entry), images: Array(300).fill(entry),
            audio: Array(300).fill(entry), video: Array(300).fill(entry),
            categories: Array(300).fill({ type: 'art', data: 'digital' }),
        };
        const { tis } = await load(body, { rawPath });
        for (const field of ['files', 'images', 'audio', 'video']) expect(tis[field]).toHaveLength(256);
        expect(tis.categories).toHaveLength(128);
        expect(rawPath).toHaveBeenCalledTimes(4 * 256);
    });

    it('rejects a legacy description over its limit and accepts the boundary', async () => {
        expect((await load({ asset: 'Example', description: 'a'.repeat(128 * 1024 + 1) })).state).toBe('error');
        expect((await load({ asset: 'Example', description: 'a'.repeat(128 * 1024) })).state).toBe('ok');
    });

    it('scans description picture addresses with linear list work', () => {
        const count = 400;
        const description = Array.from({ length: count }, (_, i) => `https://example.test/${i}.png`).join(' ');
        const original = Array.prototype.forEach;
        let visited = 0;
        const spy = vi.spyOn(Array.prototype, 'forEach').mockImplementation(function (...args) {
            visited += this.length;
            return original.apply(this, args);
        });
        let tis;
        try { tis = legacyJsonToTis({ description }); } finally { spy.mockRestore(); }
        expect(tis.images).toHaveLength(256);
        expect(visited).toBeLessThan(count * 20);
        expect(new Set(tis.images.map((entry) => entry.data)).size).toBe(tis.images.length);
    });
});

describe('metadata action network', () => {
    it.each(['TBTC', 'TLTC', 'TDOGE', 'RBTC', 'RLTC', 'RDOGE', 'BTC', 'LTC', 'DOGE'])('uses the network of %s', (pageCoin) => {
        const rawPath = (coin, index) => `${coin}:${index}`;
        const prefix = /^[TR]/.test(pageCoin) ? pageCoin[0] : '';
        expect(metadataUrl('action:DOGE:7', { rawPath, pageCoin })).toBe(`${prefix}DOGE:7`);
    });

    it('passes the page network through the loader', async () => {
        const readMetadata = vi.fn().mockResolvedValue({ status: 200, text: '{}' });
        await loadTis('action:DOGE:7', { coin: 'TBTC', rawPath: (coin, index) => `${coin}:${index}`, readMetadata });
        expect(readMetadata).toHaveBeenCalledWith({ url: 'TDOGE:7', coin: 'TBTC', tick: undefined });
    });
});
