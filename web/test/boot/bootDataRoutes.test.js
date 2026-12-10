// Copyright © 2025-2026 Dankest, LLC
// SPDX-License-Identifier: AGPL-3.0-or-later

import { describe, expect, it, vi } from 'vitest';

import { startInitialRouteData } from '../../src/shell/bootData.js';

const HASH = '367f7a7073b833b8e0aa5d4e0468e5d8f6f1721973ffe0b7dcdd222c7d3b1eab';
const ADDRESS = 'tb1qajdjrkklarrz7mf03xl5xl46erhtyv73dxrtxn';

function fakeClient() {
    const prefetch = vi.fn(() => new Promise(() => {}));
    return { prefetch, read: vi.fn(), readNetwork: vi.fn(), readTabCounts: vi.fn(), readCount: vi.fn() };
}

describe('boot data routing for the special pages', () => {
    it.each([
        ['tx', { kind: 'page', page: 'tx', coin: 'TBTC', network: 'testnet', hash: HASH, id: HASH }, 'transactionWithPrimaryAction'],
        ['address', { kind: 'page', page: 'address', coin: 'TBTC', network: 'testnet', id: ADDRESS }, 'address'],
        ['token', { kind: 'page', page: 'token', coin: 'TBTC', network: 'testnet', id: 'XCHAIN' }, 'token'],
    ])('starts the %s page reads at boot', (_name, route, endpoint) => {
        const client = fakeClient();
        expect(startInitialRouteData(client, route, null)).not.toBeNull();
        expect(client.prefetch.mock.calls.map(([name]) => name)).toContain(endpoint);
    });
});
