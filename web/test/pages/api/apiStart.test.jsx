// Copyright © 2025–2026 Dankest, LLC
// Based on XChain Platform by Dankest, LLC – https://dankest.llc
//
// SPDX-License-Identifier: AGPL-3.0-or-later
//
// This file is part of XChain Platform. Licensed under the GNU Affero
// General Public License v3.0 or later; see LICENSE.md. A commercial
// license (without AGPL source-disclosure terms) is available -
// contact legal@dankest.llc.

import { cleanup, render, screen, waitFor } from '@testing-library/react';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { ApiStart } from '../../../src/pages/api/ApiStart.jsx';

afterEach(cleanup);

describe('ApiStart', () => {
    it('renders both start cards and loads one live token answer', async () => {
        const answer = {
            info: {
                tick: 'XCHAIN',
                owner: 'mowner',
                tick_id: 1,
                decimals: 8,
            },
            supply: {
                current: '3053378.70696070',
                max: '100000000.00000000',
            },
            runtime: '3ms',
            market: { price: '0.00000000' },
        };
        const client = { read: vi.fn().mockResolvedValue(answer) };

        render(
            <ApiStart
                coin="TBTC"
                client={client}
                origin="https://explorer.example"
            />,
        );

        expect(screen.getByText('Recommended')).toBeTruthy();
        expect(screen.getByText(
            'curl https://explorer.example/TBTC/api/token/XCHAIN',
        )).toBeTruthy();
        await waitFor(() => expect(client.read).toHaveBeenCalledTimes(1));
        expect(client.read).toHaveBeenCalledWith('token', {
            COIN: 'TBTC',
            QUERY: 'XCHAIN',
        });
        expect(await screen.findByText('live answer, 3ms')).toBeTruthy();
        expect(screen.getByText(/"tick": "XCHAIN"/)).toBeTruthy();
        expect(screen.getByText(/\/\/ 1 more fields/)).toBeTruthy();
    });

    it('renders a failed live answer in the answer box', async () => {
        const client = { read: vi.fn().mockRejectedValue(new Error('API unavailable')) };

        render(<ApiStart coin="TBTC" client={client} origin="https://explorer.example" />);

        expect((await screen.findByRole('alert')).textContent).toBe('API unavailable');
        expect(client.read).toHaveBeenCalledTimes(1);
        expect(screen.queryByText('200 OK')).toBeNull();
    });

    it('adds the truncation marker when the formatted answer is exactly 13 lines', async () => {
        const answer = {
            field01: 1,
            field02: 2,
            field03: 3,
            field04: 4,
            field05: 5,
            field06: 6,
            field07: 7,
            field08: 8,
            field09: 9,
            field10: 10,
            runtime: '4ms',
        };
        const client = { read: vi.fn().mockResolvedValue(answer) };

        render(<ApiStart coin="TBTC" client={client} origin="https://explorer.example" />);

        expect(await screen.findByText(/\/\/ 0 more fields/)).toBeTruthy();
        expect(screen.getByText('live answer, 4ms')).toBeTruthy();
    });
});
