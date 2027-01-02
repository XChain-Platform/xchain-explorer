// Copyright © 2025-2026 Dankest, LLC
// Based on XChain Platform by Dankest, LLC - https://dankest.llc
//
// SPDX-License-Identifier: AGPL-3.0-or-later
//
// This file is part of XChain Platform. Licensed under the GNU Affero
// General Public License v3.0 or later; see LICENSE.md. A commercial
// license (without AGPL source-disclosure terms) is available -
// contact legal@dankest.llc.

import { cleanup, render, screen, within } from '@testing-library/react'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'

import { ListTab } from '../../src/lists/ListTab.jsx'

beforeEach(() => {
    Object.defineProperty(HTMLElement.prototype, 'clientWidth', {
        configurable: true,
        get: () => 1000,
    })
    Object.defineProperty(HTMLElement.prototype, 'scrollWidth', {
        configurable: true,
        get: () => 100,
    })
})

afterEach(() => {
    cleanup()
    delete HTMLElement.prototype.clientWidth
    delete HTMLElement.prototype.scrollWidth
})

const params = { COIN: 'TBTC', QUERY: 'XCHAIN', TICK: 'XCHAIN' }

function renderList(tab, response) {
    const client = { read: vi.fn().mockResolvedValue(response) }
    render(<ListTab client={client} subject="token" params={params} tab={tab} />)
    return client
}

describe('token holder and bridge list values', () => {
    it('uses holder response metadata for percentage and estimated value', async () => {
        const client = renderList(
            { key: 'holders', label: 'Holders', endpoint: 'tokenHolders' },
            {
                coin_price: '0.5',
                data: [{ address: 'tb1qholder', amount: '50' }],
                supply: '200',
                total: 1,
            },
        )

        expect(await screen.findByText('25%')).toBeTruthy()
        expect(screen.getByText('25 BTC')).toBeTruthy()
        expect(client.read).toHaveBeenCalledWith('tokenHolders', params, { query: { limit: 10 } })
    })

    it('does not estimate holder value from a zero coin price', async () => {
        renderList(
            { key: 'holders', label: 'Holders', endpoint: 'tokenHolders' },
            {
                coin_price: '0',
                data: [{ address: 'tb1qholder', amount: '50' }],
                supply: '200',
                total: 1,
            },
        )

        const row = await screen.findByRole('row', { name: /tb1qholder/ })
        expect(within(row).getAllByText('–')).toHaveLength(1)
    })

    it('maps bridge transfer fields and chain-specific address links', async () => {
        const srcAddress = 'nYE1cteYw35ztiQqRAHY9TcXMgH75116d4'
        const destAddress = 'tb1qdest0000000000000000000000000000000000'
        renderList(
            {
                key: 'bridge-transfers',
                label: 'Bridge transfers',
                endpoint: 'tokenBridgeTransfers',
                unpaged: true,
            },
            [{
                amount: '12.5',
                dest_address: destAddress,
                dest_chain: 'BTC',
                effective_time: 1_704_067_200,
                snapshot_block: 164330,
                src_address: srcAddress,
                src_chain: 'DOGE',
                status: 'finalized',
                tick: 'XCHAIN',
                transfer_id: 'transfer-1',
            }],
        )

        expect(await screen.findByText('Finalized')).toBeTruthy()
        expect(screen.getByText('164,330')).toBeTruthy()
        const tokenLink = screen.getByRole('link', { name: 'XCHAIN' })
        expect(tokenLink.getAttribute('href')).toBe('/TBTC/token/XCHAIN')
        expect(tokenLink.previousSibling.textContent).toBe('12.5 ')
        expect(screen.getByRole('link', { name: srcAddress }).textContent)
            .toBe(srcAddress)
        expect(screen.getByRole('link', { name: srcAddress }).getAttribute('href'))
            .toBe(`/TDOGE/address/${srcAddress}`)
        expect(screen.getByRole('link', { name: destAddress }).textContent)
            .toBe(destAddress)
        expect(screen.getByRole('link', { name: destAddress }).getAttribute('href'))
            .toBe(`/TBTC/address/${destAddress}`)
    })
})
