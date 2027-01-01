// Copyright © 2025-2026 Dankest, LLC
// SPDX-License-Identifier: AGPL-3.0-or-later

import { cleanup, fireEvent, render, screen } from '@testing-library/react'
import { afterEach, describe, expect, it, vi } from 'vitest'

import { AddressView } from '../../src/pages/address/AddressPage.jsx'
import { TokenDataTabs } from '../../src/pages/token/tokenTabs.js'

function leg(action_index, ordinal, legs_total) {
    return {
        action_index,
        amount: String(ordinal + 1),
        block_index: action_index,
        destination: `destination-${action_index}-${ordinal}`,
        legs_total: String(legs_total),
        leg_total: String(legs_total),
        mixed_tokens: 0,
        source: 'source',
        tick: 'TOKEN',
        timestamp: 1_700_000_000,
    }
}

const rows = [
    ...Array.from({ length: 3 }, (_, ordinal) => leg(3, ordinal, 3)),
    ...Array.from({ length: 10 }, (_, ordinal) => leg(40, ordinal, 40)),
]

function sendsClient() {
    return {
        read: vi.fn(async (endpoint) => endpoint.endsWith('Sends')
            ? { total: 2, data: rows }
            : { total: 0, data: [] }),
        readCount: vi.fn(async (endpoint) => ({
            total: endpoint.endsWith('Sends') ? 2 : 0,
            data: [],
        })),
    }
}

function renderAddressSends(client) {
    render(
        <AddressView
            coin="TBTC"
            address="source"
            data={{
                info: {},
                network: { coin: { name: 'Bitcoin' } },
                balances: { total: 0, data: [] },
                historyTotal: 0,
                historyFirst: null,
            }}
            client={client}
        />,
    )
    fireEvent.click(screen.getByRole('tab', { name: 'Sends' }))
}

function renderTokenSends(client) {
    render(
        <TokenDataTabs
            coin="TBTC"
            tick="TOKEN"
            client={client}
            overview={<div id="token-panel">Overview</div>}
            details={<div id="token-panel">Details</div>}
        />,
    )
    fireEvent.click(screen.getByRole('tab', { name: 'Sends' }))
}

afterEach(cleanup)

describe('capped per-leg sends', () => {
    it.each([
        ['address', renderAddressSends, 'addressSends'],
        ['token', renderTokenSends, 'tokenSends'],
    ])('shows one %s row per send with one-line recipient bubbles', async (_name, renderSends, endpoint) => {
        const client = sendsClient()
        renderSends(client)

        expect(await screen.findByRole('link', { name: '40 recipients' })).toBeTruthy()
        expect(screen.getByRole('link', { name: '3 recipients' })).toBeTruthy()
        const rowsShown = document.querySelectorAll('tbody tr')
        expect(rowsShown).toHaveLength(2)
        expect([...rowsShown].every((row) => (
            row.querySelector('a[href="/TBTC/action/40"]')?.closest('td')?.childElementCount === 1
            || row.querySelector('a[href="/TBTC/action/3"]')?.closest('td')?.childElementCount === 1
        ))).toBe(true)
        expect(screen.queryByText(/more legs/i)).toBeNull()
        expect(client.read).toHaveBeenCalledWith(
            endpoint,
            expect.any(Object),
            { query: { limit: 10 } },
        )
    })
})
