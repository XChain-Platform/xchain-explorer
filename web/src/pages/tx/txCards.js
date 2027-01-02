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

const present = value => value !== null && value !== undefined && value !== '';

const sortedActions = tx => [...(tx?.actions ?? [])]
  .sort((left, right) => Number(left.action_index) - Number(right.action_index));

export function feeLabel(key) {
  const name = key.startsWith('fee_') ? key.slice(4) : key;

  if (name === 'xchain_amount') return 'XChain Amount';

  return name
    .split('_')
    .map(part => part.charAt(0).toUpperCase() + part.slice(1))
    .join(' ');
}

export function feeKind(key) {
  if (key === 'source' || key === 'destination') return 'address';
  if (['amount', 'gas_cost', 'gas_price', 'xchain_amount', 'native_coin_amount'].includes(key)) {
    return 'amount';
  }
  if (['payment_mode', 'oracle_round', 'fee_preference', 'fee_version'].includes(key)) {
    return 'int';
  }
  return 'text';
}

export function overviewRows(tx, primary = {}) {
  const actions = tx?.actions ?? [];
  const rows = [
    { label: 'Status', kind: 'status', value: primary.status },
    { label: 'Block', kind: 'int', value: tx?.block_index },
    { label: 'Time', kind: 'time', value: tx?.timestamp },
    { label: 'Source', kind: 'address', value: tx?.source },
    { label: 'Actions', kind: 'int', value: actions.length },
  ];

  if (primary.fee && primary.fee.amount != null) {
    rows.push({
      label: 'Protocol fee',
      kind: 'fee',
      value: { amount: primary.fee.amount, tick: primary.fee.tick },
    });
  }
  if (typeof tx?.network_fee === 'number' && Number.isFinite(tx.network_fee)) {
    rows.push({ label: 'Network fee', kind: 'networkFee', value: tx.network_fee });
  }
  if (primary.gas_used != null) {
    rows.push({
      label: 'Gas used',
      kind: 'gas',
      value: { used: primary.gas_used, limit: primary.gas_limit },
    });
  }

  return rows.filter(row => present(row.value));
}

export function technicalRows(tx, primary = {}) {
  const rows = [
    { label: 'Transaction index', kind: 'int', value: tx?.tx_index },
  ].filter(row => row.value != null);

  for (const action of sortedActions(tx)) {
    rows.push({
      label: `${action.action} index`,
      kind: 'action',
      value: action.action_index,
    });
  }

  for (const [key, value] of Object.entries(primary.fee ?? {})) {
    if (value == null) continue;
    rows.push({ label: `Fee ${feeLabel(key)}`, kind: feeKind(key), value, name: key });
  }

  return rows;
}

export function actionRows(tx, primary = {}) {
  const emissions = primary.emissions ?? [];

  return sortedActions(tx).map(action => {
    const isPrimary = String(action.action_index) === String(primary.action_index);
    const info = isPrimary
      ? { ...(action.details ?? {}), ...primary }
      : { ...(action.details ?? {}) };
    if (isPrimary && action.action === 'SEND' && !Array.isArray(info.sends)) info.sends = [];
    return {
      index: action.action_index,
      action: action.action,
      status: action.status,
      details: action.details ?? null,
      info,
      emittedBy: emissions.some(emission => (
        String(emission.action_index) === String(action.action_index)
      )) ? primary.action_index : null,
    };
  });
}
