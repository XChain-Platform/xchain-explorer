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
import { listPageSize } from '../../lists/listPaging.js';
import { getPreference } from '../../shell/preferences.js';
import { withStatus } from '../action/actionStatus.js';
import { confirmations, primaryAction } from './summary.js';

async function readTransaction(read, coin, hash) {
    try {
        return await read(
            'transactionWithPrimaryAction',
            { COIN: coin, HASH: hash },
            { query: { include: 'primary_action', view: 'summary' } },
        );
    } catch (error) {
        if (error?.status === 404 || error?.status === 400) {
            try {
                return await read(
                    'transactionWithPrimaryAction',
                    { COIN: coin, HASH: hash },
                    { query: { include: 'primary_action' } },
                );
            } catch (fallbackError) {
                if (missFromError('tx', fallbackError)) return null;
                throw fallbackError;
            }
        }
        if (missFromError('tx', error)) return null;
        throw error;
    }
}

async function readTxState(read, coin, hash) {
    const limit = listPageSize(getPreference('rows'));
    try {
        return await read('txState', { COIN: coin, HASH: hash }, {
            query: { view: 'summary', limit },
        });
    } catch (error) {
        if (error?.status !== 404 && error?.status !== 400) throw error;
        return read('txState', { COIN: coin, HASH: hash });
    }
}

function hasIndex(action) {
    return action?.action_index !== null
        && action?.action_index !== undefined
        && action?.action_index !== '';
}

async function pendingResult(tx, lifecycle, networkRequest) {
    const actions = (tx?.actions ?? [])
        .map(({ action }) => action)
        .filter((action) => action !== null && action !== undefined && action !== '');
    const lifecycleActions = (lifecycle?.actions ?? [])
        .filter((action) => typeof action === 'string' && action !== '');
    return {
        miss: false,
        state: lifecycle?.state ?? 'unconfirmed',
        lifecycle: {
            ...tx,
            ...lifecycle,
            state: lifecycle?.state ?? 'unconfirmed',
            action: lifecycle?.action ?? actions[0] ?? null,
            actions: lifecycleActions.length > 0 ? lifecycleActions : actions,
            data: lifecycle?.data ?? tx?.tx_data ?? null,
            data_preview: lifecycle?.data_preview ?? tx?.tx_data_preview ?? null,
            data_length: lifecycle?.data_length ?? tx?.tx_data_length ?? null,
            first_seen: lifecycle?.first_seen ?? tx?.timestamp ?? null,
            pending: lifecycle?.pending ?? null,
        },
        network: await networkRequest,
    };
}

// Gives the header a status even when only the legs, or only the list row, carry one.
async function primaryWithStatus(read, coin, selected, primary) {
    const judged = await withStatus(primary, () => read('action', {
        COIN: coin, INDEX: primary.action_index ?? selected?.action_index,
    }));
    if (judged?.status_reason || judged?.status) return judged;
    const listed = selected?.status_reason ?? selected?.status;
    return listed ? { ...judged, status: listed } : judged;
}

async function indexedResult(read, coin, tx, networkRequest) {
    const selected = primaryAction(tx.actions);
    const primaryRequest = Object.hasOwn(tx, 'primary_action')
        ? Promise.resolve(tx.primary_action)
        : hasIndex(selected)
            ? read('action', { COIN: coin, INDEX: selected.action_index }, {
                query: { view: 'summary' },
            }).catch((error) => {
                if (error?.status !== 404 && error?.status !== 400) throw error;
                return read('action', { COIN: coin, INDEX: selected.action_index });
            })
            : Promise.resolve(selected);
    const [network, primary] = await Promise.all([networkRequest, primaryRequest]);

    return {
        miss: false,
        tx,
        network,
        primary: await primaryWithStatus(read, coin, selected, primary),
        confirmations: confirmations(network?.network?.block, tx.block_index),
    };
}

export async function loadTransaction(client, coin, hash, read = client.read) {
    const transactionRequest = readTransaction(read, coin, hash);
    const networkRequest = read === client.read && typeof client.readNetwork === 'function'
        ? client.readNetwork(coin)
        : read('network', { COIN: coin });
    networkRequest.catch(() => {});

    let tx = null;
    let transactionError = null;
    try {
        tx = await transactionRequest;
    } catch (error) {
        transactionError = error;
    }
    if (tx !== null && !isDetailMiss('tx', { status: 200, body: tx })) {
        if (tx.pending !== true) return indexedResult(read, coin, tx, networkRequest);
    }

    let lifecycle;
    try {
        lifecycle = await readTxState(read, coin, hash);
    } catch (error) {
        if (transactionError) throw transactionError;
        throw error;
    }
    const states = new Set([
        'unconfirmed', 'confirmed', 'confirmed_indexing', 'indexed', 'dropped', 'unknown', 'unavailable',
    ]);
    if (!states.has(lifecycle?.state)) {
        if (tx?.pending === true) return pendingResult(tx, null, networkRequest);
        if (transactionError) throw transactionError;
        return { miss: true };
    }
    if (tx?.pending === true && lifecycle.state !== 'indexed') {
        return pendingResult(tx, lifecycle, networkRequest);
    }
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

export async function loadTransactionPayload(client, coin, hash, read = client.read) {
    try {
        const result = await read('transaction', { COIN: coin, HASH: hash }, {
            query: { view: 'payload' },
        });
        return result?.tx_data ?? null;
    } catch (error) {
        if (error?.status !== 404 && error?.status !== 400) throw error;
        const result = await read('transaction', { COIN: coin, HASH: hash });
        return result?.tx_data ?? result?.data ?? null;
    }
}
