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

// Paths whose mounted page keeps its own state (list page, detail tab) in the
// query string; the router leaves Back and Forward within them to that page.
const owners = new Map();

export function urlStateOwned(pathname) {
    return (owners.get(pathname) ?? 0) > 0;
}

function claim(pathname) {
    owners.set(pathname, (owners.get(pathname) ?? 0) + 1);
    return () => {
        const left = (owners.get(pathname) ?? 1) - 1;
        if (left > 0) owners.set(pathname, left);
        else owners.delete(pathname);
    };
}

export function readUrlParam(name, browser = window) {
    return new URLSearchParams(browser.location.search).get(name);
}

// The page the URL names, only when it was written at this page `size`: a page
// kept at another size (before a rows change, or an old link) opens page 1.
export function urlPage(browser = window, size = null) {
    const page = Number(readUrlParam('page', browser));
    if (!Number.isSafeInteger(page) || page < 1) return 1;
    return size === null || readUrlParam('rows', browser) === String(size) ? page : 1;
}

// The query values that name a page, with the page size they count in.
export function pageParams(page, size = null) {
    const deep = page > 1;
    return { page: deep ? page : null, rows: deep && size !== null ? size : null };
}

// Set or drop query values. A push makes one history entry (a page turn or a
// tab change); a replace corrects the current entry without adding one.
export function writeUrlParams(changes, { push = false } = {}, browser = window) {
    const url = new URL(browser.location.href);
    Object.entries(changes).forEach(([name, value]) => {
        if (value === null || value === undefined || value === '') url.searchParams.delete(name);
        else url.searchParams.set(name, String(value));
    });
    if (url.href === browser.location.href) return;
    browser.history[push ? 'pushState' : 'replaceState'](browser.history.state, '', url.href);
}

// Call `onChange` when Back or Forward moves within this page's own path.
export function useUrlState(onChange, browser = window) {
    const latest = useRef(onChange);
    latest.current = onChange;
    useEffect(() => {
        const path = browser.location.pathname;
        const release = claim(path);
        const moved = () => {
            if (browser.location.pathname === path) latest.current();
        };
        browser.addEventListener('popstate', moved);
        return () => {
            release();
            browser.removeEventListener('popstate', moved);
        };
    }, [browser]);
}

// A page's selected tab, kept in `?tab=` so Reload, Back and Forward keep it.
// `fallback` is the tab shown while the URL names none of `keys`.
export function useUrlTab(fallback, keys, browser = window) {
    const [named, setNamed] = useState(() => readUrlParam('tab', browser));
    useUrlState(() => setNamed(readUrlParam('tab', browser)), browser);
    const shown = named !== null && keys.includes(named) ? named : fallback;
    const select = useCallback((key) => {
        if (key === shown) return;
        writeUrlParams({ tab: key, page: null, rows: null, at: null, cursor: null }, { push: true }, browser);
        setNamed(key);
    }, [browser, shown]);
    return [shown, select];
}

// The page of a list paged in the browser (a tab of rows already loaded),
// kept in `?page=`; each page turn is one history entry.
export function useUrlPage(size = null, browser = window) {
    const [page, setShown] = useState(() => urlPage(browser, size));
    useUrlState(() => setShown(urlPage(browser, size)), browser);
    const turn = useCallback((next) => {
        writeUrlParams(pageParams(next, size), { push: true }, browser);
        setShown(next);
    }, [browser, size]);
    return [page, turn];
}

// A local or already-counted list page, bounded before it reads or draws. A
// typed page beyond the list is corrected in place to the nearest real page.
export function useBoundedUrlPage(total, size, browser = window) {
    const [namedPage, turn] = useUrlPage(size, browser);
    const count = Math.max(0, Number(total) || 0);
    const pages = Math.max(1, Math.ceil(count / size));
    const page = Math.min(namedPage, pages);
    const expected = pageParams(page, size);
    const rawPage = readUrlParam('page', browser);
    const rawRows = readUrlParam('rows', browser);
    useEffect(() => {
        const expectedPage = expected.page === null ? null : String(expected.page);
        const expectedRows = expected.rows === null ? null : String(expected.rows);
        if (rawPage === expectedPage && rawRows === expectedRows) return;
        writeUrlParams(expected, {}, browser);
        if (page !== namedPage) turn(page);
    }, [browser, expected.page, expected.rows, namedPage, page, rawPage, rawRows, turn]);
    return [page, turn];
}
