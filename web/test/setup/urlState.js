// Copyright © 2025-2026 Dankest, LLC
// SPDX-License-Identifier: AGPL-3.0-or-later

import { afterEach } from 'vitest';

// Pages keep their list page and tab in the query string; clear those after
// each test so one test's page turn or tab click never opens the next on it.
const PAGE_STATE = ['page', 'rows', 'cursor', 'at', 'tab'];

afterEach(() => {
    if (typeof window === 'undefined') return;
    const url = new URL(window.location.href);
    PAGE_STATE.forEach((name) => url.searchParams.delete(name));
    if (url.href !== window.location.href) {
        window.history.replaceState(window.history.state, '', url.href);
    }
});
