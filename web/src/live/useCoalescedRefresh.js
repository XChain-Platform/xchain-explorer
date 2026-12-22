// Copyright © 2025-2026 Dankest, LLC
// Based on XChain Platform by Dankest, LLC - https://dankest.llc
//
// SPDX-License-Identifier: AGPL-3.0-or-later
//
// This file is part of XChain Platform. Licensed under the GNU Affero
// General Public License v3.0 or later; see LICENSE.md. A commercial
// license (without AGPL source-disclosure terms) is available -
// contact legal@dankest.llc.

import { useCallback, useEffect, useRef } from 'react';

export function useCoalescedRefresh(refresh, intervalMs = 1_000) {
    const refreshRef = useRef(refresh);
    const lastRun = useRef(Number.NEGATIVE_INFINITY);
    const timer = useRef(null);
    refreshRef.current = refresh;

    const run = useCallback(() => {
        timer.current = null;
        lastRun.current = Date.now();
        refreshRef.current();
    }, []);

    const schedule = useCallback(() => {
        if (timer.current !== null) return;
        const remaining = intervalMs - (Date.now() - lastRun.current);
        if (remaining <= 0) {
            run();
            return;
        }
        timer.current = setTimeout(run, remaining);
    }, [intervalMs, run]);

    useEffect(() => () => {
        if (timer.current !== null) clearTimeout(timer.current);
    }, []);

    return schedule;
}
