// Copyright © 2025-2026 Dankest, LLC
// SPDX-License-Identifier: AGPL-3.0-or-later

import { cleanup, render } from '@testing-library/react';
import { afterEach, describe, expect, it } from 'vitest';

import { addressPendingColumns } from '../../src/pages/address/addressPendingColumns.jsx';
import { pendingRowsForTab } from '../../src/pages/address/addressPending.js';
import { DataTable } from '../../src/parts/DataTable.jsx';

const ADDRESS = 'mpSv5juvz6qzPeW9Ezp112VEcVzjt3JWPP';
const HASH = 'transaction-hash';

afterEach(cleanup);

describe('waiting send destinations', () => {
    it('keeps a receiver amount and address instead of the whole send', () => {
        const pending = { data: [{
            tx_hash: HASH,
            source: 'other-sender',
            action: 'SEND',
            pending: { credits: [
                { address: ADDRESS, tick: 'TOK', amount: '4' },
                { address: 'other-recipient', tick: 'TOK', amount: '9' },
            ], debits: [] },
            pending_counts: { credits: 2 },
            recipient_total: '13',
            recipient_tick: 'TOK',
        }] };

        const rows = pendingRowsForTab(pending, ADDRESS, 'sends');
        expect(rows).toHaveLength(1);
        expect(rows[0]).toMatchObject({ amount: '4', destination: ADDRESS, tick: 'TOK' });
        const view = render(
            <DataTable columns={addressPendingColumns('sends')} rows={rows} context={{ coin: 'TBTC' }} />,
        );
        expect(view.getByRole('link', { name: ADDRESS })).toBeTruthy();
        expect(view.queryByText('2 recipients')).toBeNull();
    });

    it('does not total a mixed-token send', () => {
        const pending = { data: [{
            tx_hash: HASH,
            source: ADDRESS,
            action: 'SEND',
            pending: { credits: [
                { address: 'one', tick: 'TOK', amount: '4' },
                { address: 'two', tick: 'OTHER', amount: '9' },
            ], debits: [] },
            pending_counts: { credits: 2 },
            pending_totals: { credits: [
                { tick: 'TOK', amount: '4' },
                { tick: 'OTHER', amount: '9' },
            ] },
        }] };

        const [row] = pendingRowsForTab(pending, ADDRESS, 'sends');
        expect(row).toMatchObject({ amount: null, tick: null, _send_recipient_count: 2 });
    });
});
