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
import { confirmations, primaryAction } from './summary.js';

export async function loadTransaction(client, coin, hash) {
    const transactionRequest = client.read('transaction', { COIN: coin, HASH: hash });
    const networkRequest = client.readNetwork(coin);
    networkRequest.catch(() => {});

    let tx;
    try {
        tx = await transactionRequest;
    } catch (error) {
        if (missFromError('tx', error)) return { miss: true };
        throw error;
    }

    if (isDetailMiss('tx', { status: 200, body: tx })) return { miss: true };

    const network = await networkRequest;
    const selected = primaryAction(tx.actions);
    const primary = await client.read('action', {
        COIN: coin,
        INDEX: selected.action_index,
    });

    return {
        miss: false,
        tx,
        network,
        primary,
        confirmations: confirmations(network?.network?.block, tx.block_index),
    };
}
