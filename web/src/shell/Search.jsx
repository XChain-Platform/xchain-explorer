// Copyright © 2025–2026 Dankest, LLC
// Based on XChain Platform by Dankest, LLC – https://dankest.llc
//
// SPDX-License-Identifier: AGPL-3.0-or-later
//
// This file is part of XChain Platform. Licensed under the GNU Affero
// General Public License v3.0 or later; see LICENSE.md. A commercial
// license (without AGPL source-disclosure terms) is available -
// contact legal@dankest.llc.

import { useRef } from 'react';
import styles from './shell.module.css';

function goTo(path) {
    window.history.pushState(null, '', path);
    window.dispatchEvent(new PopStateEvent('popstate'));
}

function SearchIcon() {
    return (
        <svg aria-hidden="true" viewBox="0 0 24 24" className={styles.searchIcon}>
            <circle cx="11" cy="11" r="7" />
            <path d="m20 20-3.5-3.5" />
        </svg>
    );
}

export function Search({ network, query = '', navigate = goTo, className = '' }) {
    const inputRef = useRef(null);

    function submit(event) {
        event.preventDefault();
        const value = inputRef.current?.value.trim() || '';
        if (value) navigate(`/${network}/search/${encodeURIComponent(value)}`);
    }

    function submitOnEnter(event) {
        if (event.key !== 'Enter') return;
        event.preventDefault();
        event.currentTarget.form?.requestSubmit();
    }

    return (
        <form
            className={`${styles.search} ${className}`.trim()}
            role="search"
            onSubmit={submit}
        >
            <button type="submit" aria-label="Search">
                <SearchIcon />
            </button>
            <label className={styles.visuallyHidden} htmlFor={`search-${network}`}>
                Search the explorer
            </label>
            <input
                ref={inputRef}
                id={`search-${network}`}
                name="query"
                type="search"
                defaultValue={query}
                placeholder="Search address, token, tx or block"
                autoComplete="off"
                onKeyDown={submitOnEnter}
            />
        </form>
    );
}
