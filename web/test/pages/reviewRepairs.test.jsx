// Copyright © 2025-2026 Dankest, LLC
// SPDX-License-Identifier: AGPL-3.0-or-later

import { act, cleanup, render, screen } from '@testing-library/react';
import { afterEach, describe, expect, it, vi } from 'vitest';

import { pendingRowsForTab } from '../../src/pages/address/addressPending.js';
import { actionHeader } from '../../src/pages/action/actionSheet.js';
import { AllChainsMempoolPage } from '../../src/pages/mempool/AllChainsMempoolPage.jsx';
import { TransactionPage } from '../../src/pages/tx/TransactionPage.jsx';
import { txHeaderRows } from '../../src/pages/tx/txHeaderRows.js';
import { setPreference } from '../../src/shell/preferences.js';

const HASH = 'aa11bb22';

afterEach(() => {
    cleanup();
    vi.useRealTimers();
    window.localStorage.clear();
});

const statusOf = (rows) => rows.find((row) => row.label === 'Status')?.value;

describe('an action with no stored status', () => {
    it('is never called valid or confirmed', () => {
        const action = { action: 'ATTEST', action_index: '1', block_index: '5' };
        expect(statusOf(actionHeader(action).left)).toBe('Status unavailable');
        expect(statusOf(txHeaderRows({ block_index: 5 }, action).left)).toBe('Status unavailable');
    });
});

describe('a waiting transaction while live updates are connected', () => {
    const feed = {
        subscribe: () => () => {},
        connectionState: {
            subscribe: () => () => {},
            getSnapshot: () => CONNECTED,
            getServerSnapshot: () => CONNECTED,
        },
    };
    const CONNECTED = Object.freeze({ TBTC: 'connected' });
    const state = (name, more = {}) => ({
        tx_hash: HASH, state: name, block_index: null, block_time: null, source: null,
        action: null, data: null, pending: { credits: [], debits: [] }, indexer: {}, ...more,
    });

    async function watch(first, later) {
        vi.useFakeTimers();
        let current = first;
        const client = {
            read: vi.fn((endpoint) => (endpoint === 'txState'
                ? Promise.resolve(current)
                : Promise.reject(Object.assign(new Error('miss'), { status: 404 })))),
            readNetwork: vi.fn(() => Promise.resolve({ network: { block: 123 } })),
        };
        render(<TransactionPage coin="TBTC" client={client} liveFeed={feed}
            data={{ miss: false, lifecycle: first, network: {} }} />);
        current = later;
        await act(async () => vi.advanceTimersByTimeAsync(35_000));
    }

    it('reads again and shows the block once mined', async () => {
        await watch(state('unconfirmed'), state('confirmed', { block_index: 120, confirmations: 1 }));
        expect(screen.getByText('1 confirmation')).toBeTruthy();
    });

    it('moves the confirmations of a newly mined one on', async () => {
        await watch(state('confirmed', { block_index: 120, confirmations: 1 }),
            state('confirmed', { block_index: 120, confirmations: 2 }));
        expect(screen.getByText('2 confirmations')).toBeTruthy();
    });
});

describe('a waiting send on an address page', () => {
    const sends = (row, address) => pendingRowsForTab({ data: [{ tx_hash: HASH, ...row }] },
        address, 'sends')[0];

    it('never names the sender as the destination', () => {
        const row = sends({
            source: 'sender', action: 'SEND', pending: { credits: [], debits: [] },
            pending_counts: { credits: 0, debits: 0 }, pending_totals: { credits: [], debits: [] },
        }, 'sender');
        expect(row.destination).toBeNull();
    });

    it('totals all of a receiver\'s entries, not the ones listed', () => {
        const legs = Array.from({ length: 25 }, () => ({ address: 'me', tick: 'T', amount: '1' }));
        const row = sends({
            source: 'other', action: 'SEND', pending: { credits: legs, debits: [] },
            pending_counts: { credits: 30 },
            pending_totals: { credits: [{ tick: 'T', amount: '30' }] },
        }, 'me');
        expect(row).toMatchObject({ amount: '30', destination: 'me', tick: 'T' });
    });
});

describe('the all-chains mempool title', () => {
    it('names the one chain the visitor chose', () => {
        setPreference('chain', 'DOGE');
        render(<AllChainsMempoolPage network="mainnet"
            client={{ read: () => Promise.resolve({ data: [], total: 0 }) }}
            liveFeed={{ subscribe: () => () => {} }} />);
        expect(screen.getByText(/^Dogecoin DOGE · Mainnet · /)).toBeTruthy();
        expect(screen.queryByText(/^All chains/)).toBeNull();
    });
});
