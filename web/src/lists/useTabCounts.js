// Copyright © 2025-2026 Dankest, LLC
// Based on XChain Platform by Dankest, LLC - https://dankest.llc
//
// SPDX-License-Identifier: AGPL-3.0-or-later
//
// This file is part of XChain Platform. Licensed under the GNU Affero
// General Public License v3.0 or later; see LICENSE.md. A commercial
// license (without AGPL source-disclosure terms) is available -
// contact legal@dankest.llc.

import { useCallback, useEffect, useRef, useState } from 'react';

import { TAB_COUNT_CACHE_MS, apiClient } from '../api/client.js';

const EMPTY_TABS = Object.freeze([]);
const EMPTY_OBJECT = Object.freeze({});

function tabParams(tab, params) {
    return typeof tab.params === 'function' ? tab.params(params) : { ...params, ...tab.params };
}

export function rowsFromResponse(response) {
    if (Array.isArray(response)) return response;
    return Array.isArray(response?.data) ? response.data : [];
}

export function countFromResponse(response) {
    const total = Number(response?.total);
    return Number.isFinite(total) && total >= 0 ? total : rowsFromResponse(response).length;
}

async function readTabCount(client, tab, params) {
    const requestParams = tabParams(tab, params);
    if (tab.unpaged) {
        const response = await client.read(tab.endpoint, requestParams, { cacheMs: TAB_COUNT_CACHE_MS });
        return { count: rowsFromResponse(response).length, response };
    }
    const response = await client.readCount(tab.endpoint, requestParams, tab.query);
    return { count: countFromResponse(response), response: null };
}

function initialState(initialResponses, initialCounts) {
    const counts = { ...initialCounts };
    for (const [key, response] of Object.entries(initialResponses)) {
        if (!Object.hasOwn(counts, key)) counts[key] = countFromResponse(response);
    }
    return counts;
}

function readableTabs(tabs, initialResponses, initialCounts) {
    return tabs.filter((tab) => tab.endpoint
        && !Object.hasOwn(initialResponses, tab.key)
        && !Object.hasOwn(initialCounts, tab.key));
}

export function useTabCounts({
    visible = EMPTY_TABS,
    more = EMPTY_TABS,
    params = EMPTY_OBJECT,
    subjectKey,
    initialResponses = EMPTY_OBJECT,
    initialCounts = EMPTY_OBJECT,
    client = apiClient,
} = {}) {
    const inferredKey = JSON.stringify(params);
    const subject = subjectKey ?? inferredKey;
    const [counts, setCounts] = useState(() => initialState(initialResponses, initialCounts));
    const [responses, setResponses] = useState(() => ({ ...initialResponses }));
    const [errors, setErrors] = useState({});
    const [loading, setLoading] = useState(false);
    const generation = useRef(0);
    const moreLoaded = useRef(false);
    const options = useRef(null);
    options.current = { initialCounts, initialResponses, params };

    const readTabs = useCallback(async (tabs) => {
        const currentOptions = options.current;
        const currentGeneration = generation.current;
        const planned = readableTabs(
            tabs,
            currentOptions.initialResponses,
            currentOptions.initialCounts,
        );
        if (!planned.length) return;
        setLoading(true);
        const settled = await Promise.allSettled(
            planned.map((tab) => readTabCount(client, tab, currentOptions.params)),
        );
        if (generation.current !== currentGeneration) return;
        const nextCounts = {};
        const nextResponses = {};
        const nextErrors = {};
        settled.forEach((result, index) => {
            const key = planned[index].key;
            if (result.status === 'fulfilled') {
                nextCounts[key] = result.value.count;
                if (result.value.response !== null) nextResponses[key] = result.value.response;
            } else {
                nextErrors[key] = result.reason;
            }
        });
        setCounts((current) => ({ ...current, ...nextCounts }));
        setResponses((current) => ({ ...current, ...nextResponses }));
        setErrors((current) => ({ ...current, ...nextErrors }));
        setLoading(false);
    }, [client, subject]);

    useEffect(() => {
        generation.current += 1;
        moreLoaded.current = false;
        setCounts(initialState(initialResponses, initialCounts));
        setResponses({ ...initialResponses });
        setErrors({});
        setLoading(false);
        readTabs(visible);
        return () => { generation.current += 1; };
    }, [subject, readTabs]);

    const loadMore = useCallback(() => {
        if (moreLoaded.current) return;
        moreLoaded.current = true;
        readTabs(more);
    }, [more, readTabs]);

    return { counts, responses, errors, loading, loadMore, onMoreOpen: loadMore };
}
