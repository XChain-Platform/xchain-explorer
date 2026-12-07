// Copyright © 2025-2026 Dankest, LLC
// SPDX-License-Identifier: AGPL-3.0-or-later

import { listQuery } from './listPaging.js';

function tabParams(tab, params, record) {
    return typeof tab.params === 'function'
        ? tab.params(params, record)
        : { ...params, ...tab.params };
}

function isPlainObject(value) {
    if (value === null || typeof value !== 'object') return false;

    const prototype = Object.getPrototypeOf(value);
    return prototype === Object.prototype || prototype === null;
}

function tabQuery(tab, params, record) {
    const answer = typeof tab.query === 'function'
        ? tab.query(params, record)
        : tab.query;
    return isPlainObject(answer) ? { ...answer } : {};
}

export function listTabRequest(tab, params, record, page) {
    const requestParams = tabParams(tab, params, record);
    const requestQuery = tabQuery(tab, params, record);
    const options = tab.unpaged === true
        ? Object.keys(requestQuery).length > 0 ? { query: requestQuery } : undefined
        : { query: { ...requestQuery, ...listQuery(page) } };
    return { endpoint: tab.endpoint, options, requestParams };
}

export function listTabRequestKey({ endpoint, requestParams, options }) {
    return JSON.stringify([endpoint, requestParams, options]);
}

export function startListTabPrefetch(client, tab, params, read = client.read) {
    const requestShape = listTabRequest(tab, params, null, 1);
    const key = listTabRequestKey(requestShape);
    let request;

    try {
        request = Promise.resolve(read(
            requestShape.endpoint,
            requestShape.requestParams,
            requestShape.options,
        ));
    } catch (error) {
        request = Promise.reject(error);
    }
    request.catch(() => {});

    let available = true;
    let expiring = false;
    return {
        request,
        take(candidateKey) {
            if (!available || candidateKey !== key) return null;
            if (!expiring) {
                expiring = true;
                queueMicrotask(() => { available = false; });
            }
            return request;
        },
    };
}
