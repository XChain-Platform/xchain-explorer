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

import {
  actionRows,
  feeKind,
  feeLabel,
  overviewRows,
  technicalRows,
} from '../../src/pages/tx/txCards.js';

const source = 'tb1ql64k3uy9zgamkck5v6zwf7zantafzggse38nnl';

const tx = {
  tx_hash: '988a16dfdd6be0fa4ab2d3d186df8aba0ff6d7900ceff58e311e11de3cb099a9',
  block_index: '163736',
  timestamp: '1795834344',
  network_fee: 1234,
  source,
  tx_index: '427',
  tx_data: ['EXECUTE', '0', '563', 'withdraw', 'DOGE.BRIDGEQA'].join('|'),
  actions: [
    {
      action: 'SEND',
      action_index: '567',
      status: 'valid',
      details: { tick: 'DOGE.BRIDGEQA', amount: '5', destination: source },
    },
    { action: 'EXECUTE', action_index: '566', status: 'valid' },
  ],
};

const primary = {
  action_index: '566',
  status: 'valid',
  gas_used: '1399',
  gas_limit: '1000000',
  emissions: [{ position: 0, emitted_action: 'SEND', action_index: '567' }],
  fee: {
    source,
    destination: null,
    tick: 'XCHAIN',
    amount: '0.01399',
    method: '1',
    gas_cost: '1399',
    gas_price: '0.00001',
    xchain_amount: '0.01399',
    payment_mode: 2,
    native_coin_amount: null,
    native_coin: null,
    oracle_round: null,
    fee_preference: 1,
    fee_version: 2,
  },
};

describe('transaction card rows', () => {
  it('labels and classifies fee fields', () => {
    expect(feeLabel('gas_cost')).toBe('Gas Cost');
    expect(feeLabel('xchain_amount')).toBe('XChain Amount');
    expect(feeLabel('fee_version')).toBe('Version');
    expect(feeKind('destination')).toBe('address');
    expect(feeKind('native_coin_amount')).toBe('amount');
    expect(feeKind('oracle_round')).toBe('int');
    expect(feeKind('method')).toBe('text');
  });

  it('builds the complete Overview rows in order', () => {
    const rows = overviewRows(tx, primary);

    expect(rows.map(row => row.label)).toEqual([
      'Status',
      'Block',
      'Time',
      'Source',
      'Actions',
      'Protocol fee',
      'Network fee',
      'Gas used',
    ]);
    expect(rows.at(-3)?.value).toEqual({ amount: '0.01399', tick: 'XCHAIN' });
    expect(rows.at(-2)?.value).toBe(1234);
    expect(rows.at(-1)?.value).toEqual({ used: '1399', limit: '1000000' });
  });

  it('leaves unavailable Overview values out', () => {
    const rows = overviewRows(tx);

    expect(rows.map(row => row.label)).not.toContain('Protocol fee');
    expect(rows.map(row => row.label)).not.toContain('Gas used');
  });

  it('only includes numeric Network fee values', () => {
    expect(overviewRows({ ...tx, network_fee: '1234' }, primary)
      .map(row => row.label)).not.toContain('Network fee');
    expect(overviewRows({ ...tx, network_fee: null }, primary)
      .map(row => row.label)).not.toContain('Network fee');
  });

  it('builds Technical data rows in body order', () => {
    const rows = technicalRows(tx, primary);

    expect(rows.map(row => row.label)).toEqual([
      'Transaction index',
      'Transaction data',
      'EXECUTE index',
      'SEND index',
      'Fee Source',
      'Fee Tick',
      'Fee Amount',
      'Fee Method',
      'Fee Gas Cost',
      'Fee Gas Price',
      'Fee XChain Amount',
      'Fee Payment Mode',
      'Fee Preference',
      'Fee Version',
    ]);
    expect(rows.slice(4).map(row => row.kind)).toEqual([
      'address',
      'text',
      'amount',
      'text',
      'amount',
      'amount',
      'amount',
      'int',
      'int',
      'int',
    ]);
  });

  it('builds ordered Actions rows with emission attribution', () => {
    const rows = actionRows(tx, primary);

    expect(rows.map(row => row.index)).toEqual(['566', '567']);
    expect(rows[0]).toMatchObject({ action: 'EXECUTE', emittedBy: null, details: null });
    expect(rows[1]).toMatchObject({
      action: 'SEND',
      emittedBy: '566',
      details: { tick: 'DOGE.BRIDGEQA', amount: '5', destination: source },
    });
  });

  it('does not change either response body', () => {
    const txBefore = structuredClone(tx);
    const primaryBefore = structuredClone(primary);

    overviewRows(tx, primary);
    technicalRows(tx, primary);
    actionRows(tx, primary);

    expect(tx).toEqual(txBefore);
    expect(primary).toEqual(primaryBefore);
  });

  it('handles missing actions and primary detail', () => {
    expect(overviewRows({ tx_hash: 'hash' }).find(row => row.label === 'Actions')?.value).toBe(0);
    expect(technicalRows({})).toEqual([]);
    expect(actionRows({})).toEqual([]);
  });
});
