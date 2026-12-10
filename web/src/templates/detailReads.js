// Copyright © 2025-2026 Dankest, LLC
// SPDX-License-Identifier: AGPL-3.0-or-later

import { startListTabPrefetch } from '../lists/listPrefetch.js';

export function detailTabKey(tab) {
    return tab.key ?? tab.id;
}

export function configuredDetailTabs(pageConfig) {
    const tabs = [...(pageConfig.tabs ?? []), ...(pageConfig.localTabs ?? [])];
    if (!Array.isArray(pageConfig.tabOrder)) return tabs;

    const byKey = new Map(tabs.map((tab) => [detailTabKey(tab), tab]));
    return pageConfig.tabOrder.map((key) => byKey.get(key)).filter(Boolean);
}

export function detailRequestParams(pageConfig, coin, query) {
    return { COIN: coin, ...pageConfig.params(query) };
}

export function startDetailHeaderRead(client, pageConfig, params, read = client.read) {
    try {
        return Promise.resolve(read(pageConfig.endpoint, params));
    } catch (error) {
        return Promise.reject(error);
    }
}

export function startDefaultTabPrefetch(client, pageConfig, params, read = client.read) {
    if (typeof pageConfig.defaultTab === 'function') return null;
    const tab = configuredDetailTabs(pageConfig)[0];
    if (!tab?.endpoint || tab.localRows != null) return null;
    if (typeof tab.params === 'function' || typeof tab.query === 'function') return null;
    return startListTabPrefetch(client, tab, params, read);
}
