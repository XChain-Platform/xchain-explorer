// Copyright © 2025-2026 Dankest, LLC
// Based on XChain Platform by Dankest, LLC - https://dankest.llc
//
// SPDX-License-Identifier: AGPL-3.0-or-later
//
// This file is part of XChain Platform. Licensed under the GNU Affero
// General Public License v3.0 or later; see LICENSE.md. A commercial
// license (without AGPL source-disclosure terms) is available -
// contact legal@dankest.llc.

import { useEffect, useSyncExternalStore } from 'react';

import defaultLiveFeed from './liveFeed.js';

const EMPTY_SNAPSHOT = Object.freeze({});
const noSubscribe = () => () => {};
const emptySnapshot = () => EMPTY_SNAPSHOT;

export function useLiveConnectionOpen(coin, feed = defaultLiveFeed) {
    const store = feed?.connectionState;
    const snapshot = useSyncExternalStore(
        store?.subscribe ?? noSubscribe,
        store?.getSnapshot ?? emptySnapshot,
        store?.getServerSnapshot ?? emptySnapshot,
    );
    return snapshot[String(coin).toUpperCase()] === 'connected';
}

export function useLiveRefreshPolling({
    active,
    coin,
    feed,
    refresh,
    openAtMs = null,
    openDelayMs = null,
    repeatWhenOpen = false,
}) {
    const connectionOpen = useLiveConnectionOpen(coin, feed);

    useEffect(() => {
        if (!active) return undefined;
        const openDelay = Number.isFinite(openAtMs)
            ? Math.max(0, openAtMs - Date.now())
            : openDelayMs;
        const delay = connectionOpen ? openDelay : 5_000;
        if (!Number.isFinite(delay)) return undefined;
        let timer = null;

        const clear = () => {
            if (timer !== null) clearTimeout(timer);
            timer = null;
        };
        const arm = () => {
            clear();
            if (document.hidden) return;
            timer = setTimeout(() => {
                timer = null;
                refresh();
                if (!connectionOpen || repeatWhenOpen) arm();
            }, Math.max(0, delay));
        };
        const onVisibility = () => {
            clear();
            if (document.hidden) return;
            refresh();
            arm();
        };

        document.addEventListener('visibilitychange', onVisibility);
        arm();
        return () => {
            clear();
            document.removeEventListener('visibilitychange', onVisibility);
        };
    }, [active, connectionOpen, openAtMs, openDelayMs, refresh, repeatWhenOpen]);

    return connectionOpen;
}
