// Copyright (c) 2025-2026 Dankest, LLC
// SPDX-License-Identifier: AGPL-3.0-or-later

import { describe, expect, it, vi } from 'vitest';

import { createApiClient } from '../../src/api/client.js';

function response(body) {
    return {
        status: 200,
        ok: true,
        headers: new Headers(),
        json: vi.fn().mockResolvedValue(body),
    };
}

describe('aggregate tab count client', () => {
    it('gets and caches the aggregate response without a list limit', async () => {
        const body = [{ history: 1, holders: 2, issues: 3, mints: 4, sends: 5 }];
        const fetch = vi.fn().mockResolvedValue(response(body));
        const client = createApiClient({
            fetch,
            sleep: vi.fn(),
            now: () => 0,
        });
        const params = { COIN: 'TBTC', QUERY: 'XCHAIN' };

        await expect(client.readTabCounts('tokenCounts', params)).resolves.toEqual(body);
        await expect(client.readTabCounts('tokenCounts', params)).resolves.toEqual(body);

        expect(fetch).toHaveBeenCalledOnce();
        expect(fetch.mock.calls[0][0]).toBe('/TBTC/api/counts/token/XCHAIN');
    });
});
