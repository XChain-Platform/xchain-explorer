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

import { NO_STATUS } from '../action/actionStatus.js';
import { decodedActionRow } from '../mempool/decodedAction.js';
import { baseOf } from '../../api/networks.js';
import { shiftDecimal } from '../../parts/format.js';

const present = value => value !== null && value !== undefined && value !== '';

export function txHeaderRows(tx, primary = {}, coin) {
  const left = [
    { label: 'Status', kind: 'status', value: primary.status_reason ?? primary.status ?? NO_STATUS },
    { label: 'Block', kind: 'int', value: tx?.block_index },
    { label: 'Time', kind: 'time', value: tx?.timestamp },
    { label: 'Source', kind: 'address', value: tx?.source },
  ];
  const right = [
    { label: 'Actions', kind: 'int', value: tx?.actions?.length ?? 0 },
  ];

  if (primary.fee?.amount != null) {
    right.push({
      label: 'Protocol fee',
      kind: 'fee',
      value: { amount: primary.fee.amount, tick: primary.fee.tick },
    });
  }
  if (Number.isFinite(tx?.network_fee)) {
    right.push({
      label: 'Network fee',
      kind: 'fee',
      value: { amount: shiftDecimal(tx.network_fee, -8), tick: baseOf(coin) },
    });
  }
  if (primary.gas_used != null) {
    right.push({
      label: 'Gas used',
      kind: 'gas',
      value: { used: primary.gas_used, limit: primary.gas_limit },
    });
  }

  right.push(decodedActionRow(tx?.tx_data ?? tx?.tx_data_preview));

  return {
    left: left.filter(row => present(row.value)),
    right: right.filter(row => present(row.value)),
  };
}

export function pendingTxHeaderRows(state) {
  const firstSeen = state.state === 'unconfirmed' ? state.first_seen : null;
  const indexing = state.state === 'confirmed_indexing' ? state.indexer ?? {} : null;
  const chainOnly = state.state === 'confirmed';
  const actions = Array.isArray(state.actions) && state.actions.length > 0
    ? state.actions
    : present(state.action) ? [state.action] : [];
  return {
    left: [
      { label: 'Status', kind: 'pendingStatus', value: state },
      { label: 'Indexing', kind: 'indexing', value: indexing },
      { label: 'Block', kind: 'block', value: chainOnly ? state.block_index : null },
      { label: 'Time', kind: 'time', value: chainOnly ? state.block_time : null },
      { label: 'First seen', kind: 'time', value: firstSeen },
      { label: 'Source', kind: 'address', value: state.source },
    ].filter(row => present(row.value)),
    right: [
      { label: actions.length === 1 ? 'Action' : 'Actions', kind: 'text', value: actions.join(', ') },
      { label: 'Confirmations', kind: 'confirmations', value: chainOnly ? state.confirmations : null },
      decodedActionRow(state.data ?? state.data_preview),
    ].filter(row => present(row.value)),
  };
}
