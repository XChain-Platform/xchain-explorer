// Copyright © 2025-2026 Dankest, LLC
// Based on XChain Platform by Dankest, LLC - https://dankest.llc
//
// SPDX-License-Identifier: AGPL-3.0-or-later
//
// This file is part of XChain Platform. Licensed under the GNU Affero
// General Public License v3.0 or later; see LICENSE.md. A commercial
// license (without AGPL source-disclosure terms) is available -
// contact legal@dankest.llc.

import { cleanup, render, within } from '@testing-library/react'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'

import { TOKEN_COLUMNS } from '../../src/lists/tokenColumns.js'
import { DataTable } from '../../src/parts/DataTable.jsx'

vi.mock('@xchain-wallet/core/ui/AddressText.jsx', () => ({
    AddressText: ({ address }) => <span data-address-text="">{address}</span>,
}))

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

describe('bridge transfer details', () => {
    it('fits full bridge addresses with chain-specific links', () => {
        const srcAddress = 'nYE1cteYw35ztiQqRAHY9TcXMgH75116d4'
        const destAddress = 'tb1qdest0000000000000000000000000000000000'
        const view = render(
            <DataTable
                columns={TOKEN_COLUMNS['bridge-transfers']}
                context={{ coin: 'TBTC', list: 'bridge-transfers' }}
                rows={[{
                    amount: '1',
                    dest_address: destAddress,
                    dest_chain: 'BTC',
                    src_address: srcAddress,
                    src_chain: 'DOGE',
                    tick: 'XCHAIN',
                }]}
            />,
        )
        const details = view.getAllByRole('cell')[3]

        expect(details.textContent)
            .toBe(`1 XCHAIN from DOGE ${srcAddress} to BTC ${destAddress}`)
        expect(within(details).getByRole('link', { name: srcAddress }).getAttribute('href'))
            .toBe(`/TDOGE/address/${srcAddress}`)
        expect(within(details).getByRole('link', { name: destAddress }).getAttribute('href'))
            .toBe(`/TBTC/address/${destAddress}`)
        expect(details.querySelector('[data-fit-sentence]')).toBeTruthy()
        expect(details.querySelector('[data-address-text]')).toBeNull()
    })
})
