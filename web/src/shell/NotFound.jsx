// Copyright © 2025–2026 Dankest, LLC
// Based on XChain Platform by Dankest, LLC – https://dankest.llc
//
// SPDX-License-Identifier: AGPL-3.0-or-later
//
// This file is part of XChain Platform. Licensed under the GNU Affero
// General Public License v3.0 or later; see LICENSE.md. A commercial
// license (without AGPL source-disclosure terms) is available -
// contact legal@dankest.llc.

import { SearchX } from 'lucide-react';
import partStyles from '../parts/parts.module.css';
import styles from './notFound.module.css';

const POPULAR_PAGES = Object.freeze([
    ['Tokens', 'tokens'],
    ['Actions', 'actions'],
    ['Markets', 'markets'],
    ['Validators', 'validators'],
]);

function networkHref(network, path = '') {
    const root = network ? `/${network}` : '';
    return `${root}${path ? `/${path}` : ''}` || '/';
}

function readRequestedPath(doc) {
    const path = doc?.location?.pathname;
    return typeof path === 'string' && path.length > 0 ? path : '/';
}

function navigateDocument(doc, path) {
    const view = doc?.defaultView;
    if (!view?.history?.pushState) return;
    view.history.pushState(null, '', path);
    const PopStateEventClass = view.PopStateEvent;
    if (PopStateEventClass) view.dispatchEvent(new PopStateEventClass('popstate'));
}

export function NotFoundActions({ network, doc = globalThis.document }) {
    const focusSearch = (event) => {
        event.preventDefault();
        doc?.querySelector?.('form[role="search"] input[type="search"]')?.focus?.();
    };

    return (
        <div className={styles.actions} style={{ gap: 'var(--xc-space-2)' }}>
            <a
                className={`${partStyles.viewButton} ${styles.primaryAction}`}
                href={networkHref(network)}
            >
                Go to the home page
            </a>
            <a className={partStyles.viewButton} href="#search" onClick={focusSearch}>
                Search the explorer
            </a>
        </div>
    );
}

export function NotFound({
    network,
    doc = globalThis.document,
    navigate,
}) {
    const requestedPath = readRequestedPath(doc);
    const submitSearch = (event) => {
        event.preventDefault();
        const form = event.currentTarget;
        const input = form?.elements?.namedItem?.('query');
        const query = typeof input?.value === 'string' ? input.value.trim() : '';
        if (!query) return;
        const path = networkHref(network, `search/${encodeURIComponent(query)}`);
        if (typeof navigate === 'function') navigate(path);
        else navigateDocument(doc, path);
    };

    return (
        <main className={styles.page}>
            <section className={styles.card} aria-labelledby="not-found-title">
                <div className={styles.iconCircle} aria-hidden="true">
                    <SearchX />
                </div>
                <header>
                    <h1 id="not-found-title" className={styles.title}>Page not found</h1>
                </header>
                <p className={styles.message}>This page does not exist on the XChain Explorer.</p>
                <code className={styles.path} title={requestedPath}>{requestedPath}</code>
                <form
                    id="search"
                    className={styles.search}
                    role="search"
                    aria-label="Search this page"
                    onSubmit={submitSearch}
                >
                    <label className={styles.visuallyHidden} htmlFor="not-found-query">
                        Search the explorer
                    </label>
                    <input
                        id="not-found-query"
                        name="query"
                        type="search"
                        placeholder="Address, token, tx or block"
                    />
                    <button type="submit">Search</button>
                </form>
                <NotFoundActions network={network} doc={doc} />
                <nav className={styles.popular} aria-label="Popular pages">
                    <span>Popular pages:</span>
                    {POPULAR_PAGES.map(([label, path]) => (
                        <a key={path} href={networkHref(network, path)}>{label}</a>
                    ))}
                </nav>
            </section>
        </main>
    );
}
