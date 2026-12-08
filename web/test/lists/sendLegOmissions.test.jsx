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
    ])('keeps every %s Sends tab row on one line', async (_name, renderSends, endpoint) => {
        const client = sendsClient()
        renderSends(client)

        expect(await screen.findAllByTitle('destination-40-9')).toHaveLength(2)
        const destinations = [...document.querySelectorAll('a[title^="destination-"]')]
        expect(destinations).toHaveLength(13)
        expect(destinations.every((link) => link.closest('td')?.childElementCount === 1)).toBe(true)
        expect(screen.queryByText(/more legs/i)).toBeNull()
        expect(client.read).toHaveBeenCalledWith(
            endpoint,
            expect.any(Object),
            { query: { limit: 10 } },
        )
    })
})
