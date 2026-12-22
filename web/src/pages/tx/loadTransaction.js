// Copyright © 2025–2026 Dankest, LLC
// Based on XChain Platform by Dankest, LLC – https://dankest.llc
//
// SPDX-License-Identifier: AGPL-3.0-or-later
//
// This file is part of XChain Platform. Licensed under the GNU Affero
// General Public License v3.0 or later; see LICENSE.md. A commercial
// license (without AGPL source-disclosure terms) is available -
// contact legal@dankest.llc.

import { isDetailMiss, missFromError } from '../detailMiss.js';
import { loadTxState } from './loadTxState.js';
import { confirmations, primaryAction } from './summary.js';

async function readTransaction(read, coin, hash) {
    try {
        return await read(
            'transactionWithPrimaryAction',
            { COIN: coin, HASH: hash },
            { query: { include: 'primary_action' } },
        );
    } catch (error) {
        if (missFromError('tx', error)) return null;
        throw error;
    }
}

async function indexedResult(read, coin, tx, networkRequest) {
    const selected = primaryAction(tx.actions);
    const primaryRequest = Object.hasOwn(tx, 'primary_action')
        ? Promise.resolve(tx.primary_action)
        : read('action', { COIN: coin, INDEX: selected.action_index });
    const [network, primary] = await Promise.all([networkRequest, primaryRequest]);

    return {
        miss: false,
        tx,
        network,
        primary,
        confirmations: confirmations(network?.network?.block, tx.block_index),
    };
}

export async function loadTransaction(client, coin, hash, read = client.read) {
    const transactionRequest = readTransaction(read, coin, hash);
    const networkRequest = read === client.read && typeof client.readNetwork === 'function'
        ? client.readNetwork(coin)
        : read('network', { COIN: coin });
    networkRequest.catch(() => {});

    let tx = await transactionRequest;
    if (tx !== null && !isDetailMiss('tx', { status: 200, body: tx })) {
        return indexedResult(read, coin, tx, networkRequest);
    }

    const lifecycle = await loadTxState(client, coin, hash, read);
    const states = new Set(['unconfirmed', 'confirmed_indexing', 'indexed']);
    if (!states.has(lifecycle?.state)) return { miss: true };
    if (lifecycle?.state === 'indexed') {
        tx = await readTransaction(read, coin, hash);
        if (tx !== null && !isDetailMiss('tx', { status: 200, body: tx })) {
            return indexedResult(read, coin, tx, networkRequest);
        }
    }

    return {
        miss: false,
        state: lifecycle?.state ?? 'unknown',
        lifecycle,
        network: await networkRequest,
    };
}
