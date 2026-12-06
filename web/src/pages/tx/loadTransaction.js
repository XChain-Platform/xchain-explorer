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

async function readTransaction(client, coin, hash) {
    try {
        return await client.read('transaction', { COIN: coin, HASH: hash });
    } catch (error) {
        if (missFromError('tx', error)) return null;
        throw error;
    }
}

export async function loadTransaction(client, coin, hash) {
    const transactionRequest = readTransaction(client, coin, hash);
    const networkRequest = client.readNetwork(coin);
    networkRequest.catch(() => {});

    const tx = await transactionRequest;
    if (tx === null || isDetailMiss('tx', { status: 200, body: tx })) {
        return { miss: true };
    }

    const selected = primaryAction(tx.actions);
    const primaryRequest = client.read('action', {
        COIN: coin,
        INDEX: selected.action_index,
    });
    const [network, primary] = await Promise.all([networkRequest, primaryRequest]);

    return {
        miss: false,
        tx,
        network,
        primary,
        confirmations: confirmations(network?.network?.block, tx.block_index),
    };
}
