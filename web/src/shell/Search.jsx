// Copyright © 2025–2026 Dankest, LLC
// Based on XChain Platform by Dankest, LLC – https://dankest.llc
//
// SPDX-License-Identifier: AGPL-3.0-or-later
//
// This file is part of XChain Platform. Licensed under the GNU Affero
// General Public License v3.0 or later; see LICENSE.md. A commercial
// license (without AGPL source-disclosure terms) is available -
// contact legal@dankest.llc.

import {
    useEffect, useMemo, useRef, useState,
} from 'react';
import { apiClient } from '../api/client.js';
import { NETWORK_COINS } from '../api/networks.js';
import { SearchSuggest } from './SearchSuggest.jsx';
import {
    isDirectSearchQuery, suggestedPages, suggestionRows, tokenSuggestions,
} from './searchSuggest.js';
import styles from './shell.module.css';

const TOKEN_DEBOUNCE_MS = 350;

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

async function readTokens(client, coins, query, signal) {
    const reads = await Promise.all(coins.map(async (coin) => {
        try {
            const data = await client.read(
                'typedSearch',
                { COIN: coin, QUERY: query, TYPE: 'token' },
                { signal },
            );
            return { coin, data };
        } catch {
            return { coin, data: null };
        }
    }));
    return tokenSuggestions(reads);
}

function useOutsideClose(formRef, setOpen) {
    useEffect(() => {
        const closeOutside = (event) => {
            if (!formRef.current?.contains(event.target)) setOpen(false);
        };
        document.addEventListener('mousedown', closeOutside);
        document.addEventListener('click', closeOutside);
        document.addEventListener('touchstart', closeOutside);
        return () => {
            document.removeEventListener('mousedown', closeOutside);
            document.removeEventListener('click', closeOutside);
            document.removeEventListener('touchstart', closeOutside);
        };
    }, [formRef, setOpen]);
}

function useTokenMatches({ client, coins, network, query }) {
    const tokenCache = useRef(new Map());
    const [tokens, setTokens] = useState([]);
    useEffect(() => {
        setTokens([]);
        if (query.length < 3 || isDirectSearchQuery(query)) return undefined;

        const key = `${network}:${query}`;
        const cached = tokenCache.current.get(key);
        if (cached) {
            setTokens(cached);
            return undefined;
        }

        let active = true;
        const controller = new AbortController();
        const timer = setTimeout(() => {
            readTokens(client, coins, query, controller.signal).then((matches) => {
                if (!active || controller.signal.aborted) return;
                tokenCache.current.set(key, matches);
                setTokens(matches);
            });
        }, TOKEN_DEBOUNCE_MS);
        return () => {
            active = false;
            clearTimeout(timer);
            controller.abort();
        };
    }, [client, coins, network, query]);
    return tokens;
}

function useSearchKeyboard({
    canOpen, navigate, open, rows, selectedIndex, setOpen, setSelectedIndex,
}) {
    return (event) => {
        if (event.key === 'Escape') {
            if (open) event.preventDefault();
            setOpen(false);
            setSelectedIndex(-1);
            return;
        }
        if ((event.key === 'ArrowDown' || event.key === 'ArrowUp') && canOpen) {
            event.preventDefault();
            setOpen(true);
            setSelectedIndex((index) => {
                if (event.key === 'ArrowDown') return (index + 1) % rows.length;
                return index <= 0 ? rows.length - 1 : index - 1;
            });
            return;
        }
        if (event.key !== 'Enter') return;
        event.preventDefault();
        if (open && selectedIndex >= 0 && rows[selectedIndex]) {
            setOpen(false);
            navigate(rows[selectedIndex].href);
            return;
        }
        event.currentTarget.form?.requestSubmit();
    };
}

function useSearchModel({ network, initialQuery, navigate, client, coins }) {
    const formRef = useRef(null);
    const [query, setQuery] = useState(initialQuery);
    const [open, setOpen] = useState(false);
    const [selectedIndex, setSelectedIndex] = useState(-1);
    const trimmedQuery = query.trim();
    const tokens = useTokenMatches({ client, coins, network, query: trimmedQuery });
    const pages = useMemo(() => suggestedPages(query), [query]);
    const rows = useMemo(() => suggestionRows({
        pages, tokens, query, network,
    }), [network, pages, query, tokens]);
    const canOpen = trimmedQuery.length >= 2;
    useOutsideClose(formRef, setOpen);

    const changeQuery = (event) => {
        const value = event.target.value;
        setQuery(value);
        setSelectedIndex(-1);
        setOpen(value.trim().length >= 2);
    };
    const submit = (event) => {
        event.preventDefault();
        if (trimmedQuery) navigate(`/${network}/search/${encodeURIComponent(trimmedQuery)}`);
        setOpen(false);
    };
    const keyDown = useSearchKeyboard({
        canOpen, navigate, open, rows, selectedIndex, setOpen, setSelectedIndex,
    });
    return {
        canOpen, changeQuery, formRef, keyDown, open, pages, query, rows,
        selectedIndex, setOpen, setSelectedIndex, submit, tokens,
    };
}

function SearchCombobox({ model, network }) {
    return (
        <input
            id={`search-${network}`}
            name="query"
            type="search"
            role="combobox"
            value={model.query}
            placeholder="Search address, token, tx or block"
            autoComplete="off"
            aria-autocomplete="list"
            aria-controls={`search-suggestions-${network}`}
            aria-expanded={model.open && model.canOpen}
            aria-activedescendant={
                model.open && model.selectedIndex >= 0
                    ? `search-suggest-option-${model.selectedIndex}`
                    : undefined
            }
            onChange={model.changeQuery}
            onFocus={() => { if (model.canOpen) model.setOpen(true); }}
            onKeyDown={model.keyDown}
        />
    );
}

function SearchForm({ model, network, className }) {
    const listboxId = `search-suggestions-${network}`;

    return (
        <form
            ref={model.formRef}
            className={`${styles.search} ${className}`.trim()}
            role="search"
            onSubmit={model.submit}
        >
            <button type="submit" aria-label="Search">
                <SearchIcon />
            </button>
            <label className={styles.visuallyHidden} htmlFor={`search-${network}`}>
                Search the explorer
            </label>
            <SearchCombobox model={model} network={network} />
            {model.open && model.canOpen && (
                <SearchSuggest
                    id={listboxId}
                    pages={model.pages}
                    tokens={model.tokens}
                    query={model.query}
                    network={network}
                    selectedIndex={model.selectedIndex}
                    onSelect={model.setSelectedIndex}
                />
            )}
        </form>
    );
}

export function Search({
    network,
    query: initialQuery = '',
    navigate = goTo,
    className = '',
    client = apiClient,
    coins = NETWORK_COINS[network] || [],
}) {
    const model = useSearchModel({ network, initialQuery, navigate, client, coins });
    return <SearchForm model={model} network={network} className={className} />;
}
