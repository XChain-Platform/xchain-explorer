// Copyright © 2025–2026 Dankest, LLC
// Based on XChain Platform by Dankest, LLC – https://dankest.llc
//
// SPDX-License-Identifier: AGPL-3.0-or-later
//
// This file is part of XChain Platform. Licensed under the GNU Affero
// General Public License v3.0 or later; see LICENSE.md. A commercial
// license (without AGPL source-disclosure terms) is available -
// contact legal@dankest.llc.

import endpoints from './endpoints.json';
import { isCoin } from './networks.js';

export const NETWORK_CACHE_MS = 30_000;
export const TAB_COUNT_CACHE_MS = 60_000;

function fillParameter(isCoin, params, parameter) {
    const value = params[parameter];
    if (value === undefined) {
        throw new RangeError(`Missing parameter: ${parameter}`);
    }
    if (parameter === 'COIN') {
        if (!isCoin(value)) {
            throw new RangeError(`Invalid coin: ${value}`);
        }
        return String(value);
    }
    return encodeURIComponent(String(value));
}

function buildUrl(context, name, params = {}, query) {
    const template = context.templates[name];
    if (typeof template !== 'string') {
        throw new RangeError(`Unknown endpoint: ${name}`);
    }
    const path = template.replace(/\{([^{}]+)\}/g, (_, parameter) => (
        fillParameter(context.isCoin, params, parameter)
    ));
    const search = new URLSearchParams();
    for (const key of Object.keys(query || {})) {
        search.append(key, String(query[key]));
    }
    const suffix = search.toString();
    return suffix ? `${path}?${suffix}` : path;
}

async function errorFor(response) {
    let body = null;
    try {
        body = await response.json();
    } catch {
        body = null;
    }
    const error = new Error(`Request failed with status ${response.status}`);
    error.status = response.status;
    error.body = body;
    return error;
}

function retryDelay(response) {
    const value = response.headers.get('Retry-After');
    const seconds = value === null || value.trim() === '' ? NaN : Number(value);
    return Math.min(10, Number.isFinite(seconds) ? Math.max(0, seconds) : 1) * 1000;
}

function requestOptions(context, method, body) {
    const options = { signal: AbortSignal.timeout(context.timeoutMs) };
    if (method !== 'GET' || body !== undefined) options.method = method;
    if (body !== undefined) {
        options.body = JSON.stringify(body);
        options.headers = { 'Content-Type': 'application/json' };
    }
    return options;
}

async function request(context, target, method, body) {
    let response = await context.fetch(target, requestOptions(context, method, body));
    if (response.status === 429 || response.status >= 500) {
        await context.sleep(retryDelay(response));
        response = await context.fetch(target, requestOptions(context, method, body));
    }
    if (!response.ok) {
        throw await errorFor(response);
    }
    return response.json();
}

async function read(context, name, params, {
    query,
    cacheMs = 0,
    method = 'GET',
    body,
} = {}, consumePrefetch = true) {
    const target = buildUrl(context, name, params, query);
    const normalizedMethod = String(method).toUpperCase();
    const requestKey = `${normalizedMethod}:${target}:${body === undefined ? '' : JSON.stringify(body)}`;
    const prefetched = consumePrefetch ? livePrefetch(context, requestKey) : null;
    if (prefetched) {
        queueMicrotask(() => {
            if (context.prefetches.get(requestKey) === prefetched) {
                context.prefetches.delete(requestKey);
            }
        });
        // A taken boot read fills the cache as the page's own read would, so a
        // later reader of the same cached data (the footer's network read) reuses it.
        if (cacheMs > 0) {
            prefetched.then((responseBody) => {
                context.cache.set(requestKey, { body: responseBody, expiresAt: context.now() + cacheMs });
            }, () => {});
        }
        return prefetched;
    }
    const cached = context.cache.get(requestKey);
    if (cached && context.now() < cached.expiresAt) {
        return cached.body;
    }
    if (cached) {
        context.cache.delete(requestKey);
    }

    let pending = context.inFlight.get(requestKey);
    if (!pending) {
        pending = request(context, target, normalizedMethod, body);
        context.inFlight.set(requestKey, pending);
        pending.finally(() => context.inFlight.delete(requestKey)).catch(() => {});
    }

    const responseBody = await pending;
    if (cacheMs > 0) {
        context.cache.set(requestKey, { body: responseBody, expiresAt: context.now() + cacheMs });
    }
    return responseBody;
}

// A boot read the page never asks for again must not answer a later visit with
// boot-time data, so a settled prefetch is handed over only for a short window.
export const PREFETCH_TTL_MS = 10000;

function livePrefetch(context, requestKey) {
    const pending = context.prefetches.get(requestKey);
    if (!pending) return null;
    const settledAt = context.prefetchSettled.get(pending);
    if (settledAt !== undefined && context.now() - settledAt > PREFETCH_TTL_MS) {
        context.prefetches.delete(requestKey);
        return null;
    }
    return pending;
}

function prefetch(context, name, params, options = {}) {
    const target = buildUrl(context, name, params, options.query);
    const method = String(options.method ?? 'GET').toUpperCase();
    const bodyKey = options.body === undefined ? '' : JSON.stringify(options.body);
    const requestKey = `${method}:${target}:${bodyKey}`;
    const existing = livePrefetch(context, requestKey);
    if (existing) return existing;

    const pending = read(context, name, params, options, false);
    context.prefetches.set(requestKey, pending);
    pending.then(() => context.prefetchSettled.set(pending, context.now()), () => {});
    pending.catch(() => {
        if (context.prefetches.get(requestKey) === pending) {
            context.prefetches.delete(requestKey);
        }
    });
    return pending;
}

export function createClient({
    templates,
    isCoin,
    fetch,
    sleep,
    now,
    timeoutMs = 10000,
}) {
    const context = {
        templates,
        isCoin,
        fetch,
        sleep,
        now,
        timeoutMs,
        inFlight: new Map(),
        cache: new Map(),
        prefetches: new Map(),
        prefetchSettled: new WeakMap(),
    };
    return {
        url: (name, params, query) => buildUrl(context, name, params, query),
        read: (name, params, options) => read(context, name, params, options),
        prefetch: (name, params, options) => prefetch(context, name, params, options),
    };
}

function defaultSleep(milliseconds) {
    return new Promise((resolve) => setTimeout(resolve, milliseconds));
}

export function createApiClient({
    fetch = (...args) => globalThis.fetch(...args),
    sleep = defaultSleep,
    now = () => Date.now(),
    timeoutMs = 10000,
} = {}) {
    const { exceptions, ...apiTemplates } = endpoints;
    const client = createClient({
        templates: { ...apiTemplates, ...exceptions },
        isCoin,
        fetch,
        sleep,
        now,
        timeoutMs,
    });
    const read = (name, params, options = {}) => client.read(
        name,
        params,
        name === 'network' && options.cacheMs === undefined
            ? { ...options, cacheMs: NETWORK_CACHE_MS }
            : options,
    );

    return {
        ...client,
        read,
        readNetwork: (coin) => read('network', { COIN: coin }),
        readTabCounts: (name, params) => read(name, params, { cacheMs: TAB_COUNT_CACHE_MS }),
        readCount: (name, params, query = {}) => client.read(
            name,
            params,
            { query: { ...query, limit: 1 }, cacheMs: TAB_COUNT_CACHE_MS },
        ),
    };
}

export const apiClient = createApiClient();
