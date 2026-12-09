// Copyright © 2025-2026 Dankest, LLC
// SPDX-License-Identifier: AGPL-3.0-or-later

import { readChainWindow } from './chainWindow.js';
import { positionKey } from './keysetLists.js';
import { listPageSize, listQuery } from './listPaging.js';
import { getPreference } from '../shell/preferences.js';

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

// Read page `page` of a paged tab as the positions (page-1)*size onward: the
// same query as listTabRequest near the top, from the bottom with `total` past
// offset 100,000, and by key (`keyAt` from the shown page) in a keyset middle.
export async function readListTabPage(read, tab, params, record, page, total, keyAt) {
    const { endpoint, options, requestParams } = listTabRequest(tab, params, record, page);
    if (tab.unpaged === true) return read(endpoint, requestParams, options);
    const size = listPageSize(getPreference('rows'));
    const query = { ...options.query };
    delete query.limit;
    delete query.page;
    const number = Number(page);
    const pageNumber = Number.isInteger(number) && number >= 1 ? number : 1;
    const window = await readChainWindow({
        read,
        endpoint,
        params: requestParams,
        query,
        start: (pageNumber - 1) * size,
        count: size,
        total,
        positionKey: positionKey(endpoint),
        keyAt,
    });
    if (window.unreachable) return { data: [], total: window.total, unreachable: true };
    if (pageNumber > 1 && window.rows.length === 0) return { data: [], total: window.total, pastEnd: true };
    if (window.whole) return window.body;
    const meta = window.body && !Array.isArray(window.body) ? window.body : {};
    return { ...meta, data: window.rows, total: window.total ?? meta.total };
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
