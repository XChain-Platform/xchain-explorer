// Copyright © 2025–2026 Dankest, LLC
// Based on XChain Platform by Dankest, LLC – https://dankest.llc
//
// SPDX-License-Identifier: AGPL-3.0-or-later
//
// This file is part of XChain Platform. Licensed under the GNU Affero
// General Public License v3.0 or later; see LICENSE.md. A commercial
// license (without AGPL source-disclosure terms) is available -
// contact legal@dankest.llc.

import { TokenIcon } from '../actions/TokenIcon.jsx';
import { suggestionRows } from './searchSuggest.js';
import styles from './searchSuggest.module.css';

function Magnifier() {
    return (
        <svg aria-hidden="true" viewBox="0 0 24 24">
            <circle cx="11" cy="11" r="7" />
            <path d="m20 20-3.5-3.5" />
        </svg>
    );
}

function SuggestionIcon({ row }) {
    if (row.kind === 'token') {
        return <TokenIcon coin={row.token.coin} tick={row.token.tick} />;
    }
    if (row.kind === 'page') {
        const Icon = row.page.icon;
        return <Icon aria-hidden="true" />;
    }
    return <Magnifier />;
}

function SuggestionCopy({ row }) {
    if (row.kind === 'page') {
        return (
            <>
                <strong>{row.page.label}</strong>
                <span>{row.page.menu} › {row.page.group}</span>
            </>
        );
    }
    if (row.kind === 'token') {
        return (
            <>
                <strong>{row.token.tick}</strong>
                <span>{row.token.coin}</span>
            </>
        );
    }
    return <strong>Search for “{row.query}”</strong>;
}

function SuggestionGroup({ label, rows, offset, selectedIndex, onSelect }) {
    if (rows.length === 0) return null;
    const headingId = `search-suggest-${label.toLowerCase()}`;
    return (
        <div role="group" aria-labelledby={headingId}>
            <div className={styles.heading} id={headingId}>{label}</div>
            {rows.map((row, localIndex) => {
                const index = offset + localIndex;
                const selected = index === selectedIndex;
                return (
                    <a
                        key={row.id}
                        id={`search-suggest-option-${index}`}
                        className={styles.row}
                        href={row.href}
                        role="option"
                        aria-selected={selected}
                        data-selected={selected ? '' : undefined}
                        onMouseEnter={() => onSelect(index)}
                    >
                        <span className={styles.icon}><SuggestionIcon row={row} /></span>
                        <span className={styles.copy}><SuggestionCopy row={row} /></span>
                    </a>
                );
            })}
        </div>
    );
}

export function SearchSuggest({
    id, pages, tokens, query, network, selectedIndex, onSelect,
}) {
    const rows = suggestionRows({ pages, tokens, query, network });
    const pageRows = rows.filter(({ kind }) => kind === 'page');
    const tokenRows = rows.filter(({ kind }) => kind === 'token');
    const searchRows = rows.filter(({ kind }) => kind === 'search');

    return (
        <div id={id} className={styles.panel} role="listbox" aria-label="Search suggestions">
            <SuggestionGroup
                label="Pages"
                rows={pageRows}
                offset={0}
                selectedIndex={selectedIndex}
                onSelect={onSelect}
            />
            <SuggestionGroup
                label="Tokens"
                rows={tokenRows}
                offset={pageRows.length}
                selectedIndex={selectedIndex}
                onSelect={onSelect}
            />
            <SuggestionGroup
                label="Search"
                rows={searchRows}
                offset={pageRows.length + tokenRows.length}
                selectedIndex={selectedIndex}
                onSelect={onSelect}
            />
        </div>
    );
}
