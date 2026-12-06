/*********************************************************************
 *
 * Copyright © 2025-2026 Dankest, LLC
 * Based on XChain Platform by Dankest, LLC - https://dankest.llc
 *
 * SPDX-License-Identifier: AGPL-3.0-or-later
 *
 * This file is part of XChain Platform. Licensed under the GNU Affero
 * General Public License v3.0 or later; see LICENSE.md. A commercial
 * license (without AGPL source-disclosure terms) is available -
 * contact legal@dankest.llc.
 *
 ********************************************************************/

export const LIST_ROUTES = Object.freeze(new Set([
    'actions',
    'addresses',
    'airdrops',
    'anchors',
    'attestations',
    'batches',
    'bet_feeds',
    'bets',
    'broadcasts',
    'callbacks',
    'checkpoints',
    'coinpay_expires',
    'coinpays',
    'collects',
    'configs',
    'contract_delegations',
    'contract_stakes',
    'contract_unstakes',
    'contracts',
    'controllers',
    'delegation_revocations',
    'delegations',
    'deploy_chunks',
    'deposits',
    'destroys',
    'dispenser_cancels',
    'dispenser_closes',
    'dispenser_edits',
    'dispenser_expires',
    'dispensers',
    'dispenses',
    'dividends',
    'executions',
    'fees',
    'files',
    'governance_proposals',
    'governance_votes',
    'issues',
    'links',
    'lists',
    'messages',
    'mints',
    'order_cancels',
    'order_edits',
    'order_expires',
    'order_matches',
    'orders',
    'polls',
    'rewards',
    'sends',
    'sleeps',
    'stakes',
    'swap_cancels',
    'swap_edits',
    'swap_expires',
    'swap_matches',
    'swaps',
    'sweeps',
    'unstakes',
    'votes',
    'withdrawals',
    'xcalls',
]));

export function actionListPath(action) {
    if (typeof action !== 'string') return null;

    const name = action.toLowerCase();
    const path = name === 'execute'
        ? 'executions'
        : name === 'deploy'
            ? 'contracts'
            : `${name}s`;
    return LIST_ROUTES.has(path) ? path : null;
}
