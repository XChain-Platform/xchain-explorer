// Copyright (c) 2025-2026 Dankest, LLC
// SPDX-License-Identifier: AGPL-3.0-or-later

import { cleanup, render } from '@testing-library/react';
import { afterEach, describe, expect, it } from 'vitest';

import { ActionDetails } from '../../src/actions/ActionDetails.jsx';
import { actionDetails } from '../../src/actions/details/index.js';
import { fieldLink, pageOf } from '../../src/links/fieldLinks.js';
import { addressCell } from '../../src/lists/cells.jsx';
import { onChain } from '../../src/lists/onChain.js';
import { NestedSections } from '../../src/pages/action/nestedSections.jsx';
import { DataTable } from '../../src/parts/DataTable.jsx';
import { tableColumns } from '../../src/templates/ListPage.jsx';
import { configs } from '../../src/templates/lists/oracles.js';

const BASE58 = 'mpSv5juvz6qzPeW9Ezp112VEcVzjt3JWPP';
const SEGWIT = 'w84f4772kj0jmwxtya0d7a99v725xuetx509n';
const hrefs = (container) => [...container.querySelectorAll('a[href]')].map((link) => link.getAttribute('href'));
const sentence = (row, coin) => hrefs(render(
    <ActionDetails coin={coin} segments={actionDetails(row.action, row, coin)} />,
).container);

afterEach(cleanup);

describe('words a sender or an author chose', () => {
    const words = { address: BASE58, tick: 'XCHAIN', block_index: 2, contract_index: 3, action_index: 4 };
    const draw = (part) => hrefs(render(
        <NestedSections action={{ action: 'XCALL', action_index: 10, ...part }} coin="TBTC" index={10} />,
    ).container);

    it.each([
        'params', 'callback_params', 'details_json', 'gates', 'options', 'ballot_options',
        'constructor_params', 'meta', 'abi', 'permissions',
    ])('stay text in %s, as a table and as an object', (name) => {
        expect(draw({ [name]: [words] })).toEqual([]);
        cleanup();
        expect(draw({ [name]: words })).toEqual([]);
        cleanup();
        expect(draw({ [name]: [{ inner: words }] })).toEqual([]);
    });

    it('leave the links of a table whose fields the protocol defines', () => {
        expect(draw({ edits: [{ address: BASE58, tick: 'XCHAIN', list_action_index: 7 }] }))
            .toEqual([`/TBTC/address/${BASE58}`, '/TBTC/token/XCHAIN', '/TBTC/action/7']);
    });
});

describe('values that cannot be an address', () => {
    it.each([
        ['TBTC', BASE58], ['TDOGE', BASE58], ['BTC', '1XChainBurnAddressXXXXXXXXXbRsd2N'],
        ['BTC', `bc1q4${SEGWIT}`], ['TBTC', `tb1q4${SEGWIT}`], ['RBTC', `bcrt1q4${SEGWIT}`],
        ['LTC', `ltc1q4${SEGWIT}`], ['TLTC', `tltc1q4${SEGWIT}`], ['RLTC', `rltc1q4${SEGWIT}`],
        ['BTC', `bc1q4${SEGWIT}`.toUpperCase()], ['TBTC', `tb1q4${SEGWIT}${'q'.repeat(20)}`],
    ])('links on %s: %s', (coin, value) => {
        expect(pageOf('address', value, coin)).toBe(`/${coin}/address/${value}`);
    });

    it.each([
        ['BTC', 'javascript:alert(1)'], ['BTC', 'XCHAIN'], ['BTC', BASE58.slice(0, 25)], ['BTC', `${BASE58}xx`],
        ['BTC', BASE58.replace('5', '0')], ['BTC', BASE58.replace('j', 'l')], ['BTC', `${BASE58} `], ['BTC', 'BURN'],
        ['BTC', `tb1q4${SEGWIT}`], ['LTC', `bc1q4${SEGWIT}`], ['DOGE', `bc1q4${SEGWIT}`],
        ['BTC', `bc1q4${SEGWIT.replace('w', 'b')}`], ['BTC', `bc1Q4${SEGWIT}`], ['BTC', 'bc1q4'],
        ['BTC', `bc1q4${SEGWIT.repeat(2)}`], ['BTC', 'C:XYZ:5'],
    ])('draw no link on %s: %s', (coin, value) => {
        expect(pageOf('address', value, coin)).toBeNull();
        expect(fieldLink('destination', value, { coin, records: [{ destination: value }] })).toBeNull();
        expect(sentence({ action: 'SWEEP', source: value, destination: value }, coin)).toEqual([]);
        for (const key of ['destination', 'other_address']) {
            const cell = addressCell('Address', key).render({ [key]: value }, 0, { coin });
            const { container } = render(<div>{cell}</div>);
            expect(hrefs(container)).toEqual([]);
            expect(container.textContent).toContain(value.slice(0, 4));
            cleanup();
        }
    });
});

describe('the chain of a priced token', () => {
    const list = (path, row, coin) => hrefs(render(
        <DataTable
            columns={tableColumns(configs.find((config) => config.path === path).columns)}
            rows={[row]} context={{ coin, network: 'testnet' }}
        />,
    ).container);

    it('comes from the price in the list of oracle prices', () => {
        const row = { coin: 'LTC', tick: 'PARENT.child', fiat: 'USD', source_chain: 'DOGE', source_address: BASE58 };
        expect(list('oracle_prices', row, 'TBTC'))
            .toEqual([`/TDOGE/address/${BASE58}`, '/TLTC/token/PARENT.child']);
        cleanup();
        expect(list('oracle_prices', { coin: 'LTC', tick: 'LTC', fiat: 'USD' }, 'TBTC')).toEqual([]);
        cleanup();
        expect(list('oracle_prices', { coin: 'LTC', tick: 'BTC', fiat: 'USD' }, 'TBTC')).toEqual(['/TLTC/token/BTC']);
    });

    it('comes from the price in the merged list of prices', () => {
        const row = onChain({ action: 'PRICE', coin: 'BTC', tick: 'XCHAIN', fiat: 'USD', value: '1' }, 'TDOGE');
        expect(list('prices', row, row.coin)).toEqual(['/TBTC/token/XCHAIN']);
    });

    it.each([
        ['a price of another chain', { coin: 'BTC' }, 'TDOGE', '/TBTC/token/XCHAIN'],
        ['a price of the same chain', { coin: 'DOGE' }, 'TDOGE', '/TDOGE/token/XCHAIN'],
        ['a merged row', onChain({ coin: 'BTC' }, 'TDOGE'), 'TDOGE', '/TBTC/token/XCHAIN'],
        ['a merged row without a chain', onChain({}, 'TDOGE'), 'TDOGE', '/TDOGE/token/XCHAIN'],
        ['a price without a chain', {}, 'TDOGE', '/TDOGE/token/XCHAIN'],
    ])('leads the sentence of %s', (_title, chain, coin, expected) => {
        expect(sentence({ action: 'PRICE', action_format: 1, tick: 'XCHAIN', fiat: 'USD', value: '1', ...chain }, coin))
            .toEqual([expected]);
    });
});
