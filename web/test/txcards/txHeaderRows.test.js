/*********************************************************************
 *
 * Copyright © 2025–2026 Dankest, LLC
 * Based on XChain Platform by Dankest, LLC – https://dankest.llc
 *
 * SPDX-License-Identifier: AGPL-3.0-or-later
 *
 * This file is part of XChain Platform. Licensed under the GNU Affero
 * General Public License v3.0 or later; see LICENSE.md. A commercial
 * license (without AGPL source-disclosure terms) is available -
 * contact legal@dankest.llc.
 *
 **********************************************************************/

import { describe, expect, it } from 'vitest';

import { txHeaderRows } from '../../src/pages/tx/txHeaderRows.js';

const tx = {
  tx_hash: 'ab12',
  block_index: 164394,
  timestamp: 1764700000,
  source: 'tb1qsource',
  actions: [{}, {}],
  network_fee: 1234,
};
const primary = {
  status: 'valid',
  fee: { amount: '0.5', tick: 'XCHAIN' },
  gas_used: 21000,
  gas_limit: 50000,
};

describe('transaction header rows', () => {
  it('builds both columns in order', () => {
    const { left, right } = txHeaderRows(tx, primary, 'TBTC');

    expect(left.map(row => row.label)).toEqual(['Status', 'Block', 'Time', 'Source']);
    expect(right.map(row => row.label)).toEqual([
      'Actions',
      'Protocol fee',
      'Network fee',
      'Gas used',
    ]);
    expect(right.find(row => row.label === 'Network fee')?.value).toEqual({
      amount: '0.00001234',
      tick: 'BTC',
    });
    expect(right.find(row => row.label === 'Protocol fee')?.value).toEqual({
      amount: '0.5',
      tick: 'XCHAIN',
    });
    expect(right.find(row => row.label === 'Actions')?.value).toBe(2);
  });

  it('uses the base coin for other testnet chains', () => {
    const { right } = txHeaderRows(tx, primary, 'TDOGE');

    expect(right.find(row => row.label === 'Network fee')?.value.tick).toBe('DOGE');
  });

  it.each([
    ['absent', undefined],
    ['null', null],
    ['a string', '1234'],
  ])('leaves out a Network fee when it is %s', (_label, networkFee) => {
    const candidate = { ...tx };
    if (networkFee === undefined) delete candidate.network_fee;
    else candidate.network_fee = networkFee;

    expect(txHeaderRows(candidate, primary, 'TBTC').right.map(row => row.label))
      .not.toContain('Network fee');
  });

  it('leaves out a missing Protocol fee', () => {
    expect(txHeaderRows(tx, {}, 'TBTC').right.map(row => row.label))
      .not.toContain('Protocol fee');
  });

  it('ends the right column with the raw data as one Decoded action row', () => {
    const { right } = txHeaderRows({ ...tx, tx_data: 'SEND|0|TOK|1|somebody' }, primary, 'TBTC');

    expect(right.at(-1)).toEqual({ label: 'Decoded action', kind: 'payload', value: 'SEND|0|TOK|1|somebody' });
  });

  it('never adds a Transaction hash row', () => {
    const { left, right } = txHeaderRows(tx, primary, 'TBTC');

    expect([...left, ...right].map(row => row.label)).not.toContain('Transaction hash');
  });

  it('does not change either argument', () => {
    const txBefore = structuredClone(tx);
    const primaryBefore = structuredClone(primary);

    txHeaderRows(tx, primary, 'TBTC');

    expect(tx).toEqual(txBefore);
    expect(primary).toEqual(primaryBefore);
  });
});
