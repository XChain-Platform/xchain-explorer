// @vitest-environment node

// Copyright © 2025–2026 Dankest, LLC
// Based on XChain Platform by Dankest, LLC – https://dankest.llc
//
// SPDX-License-Identifier: AGPL-3.0-or-later
//
// This file is part of XChain Platform. Licensed under the GNU Affero
// General Public License v3.0 or later; see LICENSE.md. A commercial
// license (without AGPL source-disclosure terms) is available -
// contact legal@dankest.llc.

import { readFile } from 'node:fs/promises';
import { describe, expect, it, vi } from 'vitest';

import { openapiAssetPlugin } from '../../vite.config.mjs';

const openapiFile = new URL('../../../docs/openapi.json', import.meta.url);

function devMiddleware(plugin) {
    let middleware;
    plugin.configureServer({
        middlewares: {
            use(handler) {
                middleware = handler;
            },
        },
    });
    return middleware;
}

describe('openapiAssetPlugin', () => {
    it('emits the canonical OpenAPI document as one build asset', async () => {
        const expectedSource = await readFile(openapiFile);
        const expectedDocument = JSON.parse(expectedSource.toString('utf8'));
        const emitted = [];
        const plugin = openapiAssetPlugin();

        await plugin.generateBundle.call({
            emitFile(file) {
                emitted.push(file);
            },
        });

        expect(emitted).toHaveLength(1);
        expect(emitted[0]).toEqual({
            type: 'asset',
            fileName: 'openapi.json',
            source: expectedSource,
        });
        expect(JSON.parse(emitted[0].source.toString('utf8'))).toEqual(expectedDocument);
        expect(expectedDocument.openapi).toBe('3.1.0');
    });

    it('serves the canonical document as JSON in development', async () => {
        const expectedSource = await readFile(openapiFile);
        const middleware = devMiddleware(openapiAssetPlugin());
        const response = {
            setHeader: vi.fn(),
            end: vi.fn(),
        };

        await new Promise((resolve, reject) => {
            response.end.mockImplementation(resolve);
            middleware({ method: 'GET', url: '/openapi.json' }, response, reject);
        });

        expect(response.setHeader).toHaveBeenCalledOnce();
        expect(response.setHeader).toHaveBeenCalledWith('Content-Type', 'application/json');
        expect(response.end).toHaveBeenCalledWith(expectedSource);
    });

    it('passes other paths to the next development middleware', () => {
        const middleware = devMiddleware(openapiAssetPlugin());
        const next = vi.fn();
        const response = {
            setHeader: vi.fn(),
            end: vi.fn(),
        };

        middleware({ method: 'GET', url: '/health' }, response, next);

        expect(next).toHaveBeenCalledOnce();
        expect(response.setHeader).not.toHaveBeenCalled();
        expect(response.end).not.toHaveBeenCalled();
    });
});
