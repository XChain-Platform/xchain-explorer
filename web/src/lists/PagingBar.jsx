// Copyright © 2025-2026 Dankest, LLC
// Based on XChain Platform by Dankest, LLC - https://dankest.llc
//
// SPDX-License-Identifier: AGPL-3.0-or-later
//
// This file is part of XChain Platform. Licensed under the GNU Affero
// General Public License v3.0 or later; see LICENSE.md. A commercial
// license (without AGPL source-disclosure terms) is available -
// contact legal@dankest.llc.

import {
    ChevronLeft,
    ChevronRight,
    ChevronsLeft,
    ChevronsRight,
} from 'lucide-react';
import { Button } from '@xchain-wallet/core/ui/Button.jsx';

import { int } from '../parts/format.js';
import styles from './listTab.module.css';

function resultText(count) {
    return `${int(count)} ${count === 1 ? 'result' : 'results'}`;
}

function PageButton({ label, disabled, icon, onClick }) {
    return (
        <Button
            variant="secondary"
            size="sm"
            className={styles.pageButton}
            icon={icon}
            aria-label={label}
            disabled={disabled}
            onClick={onClick}
        />
    );
}

export function PagingBar({ state, total, onPage, results = true }) {
    // First and Last jump to an end, which stays reachable even when the next
    // step into the unreachable middle of a very long list is not.
    const firstDisabled = !(state?.hasFirst ?? state?.hasPrev);
    const lastDisabled = !(state?.hasLast ?? state?.hasNext);
    return (
        <div className={styles.pagingBar}>
            <span className={styles.pagingEmpty} aria-hidden="true" />
            {state ? (
                <nav className={styles.pager} aria-label="List pages">
                    <span className={styles.pagerButtons}>
                        <PageButton
                            label="First"
                            disabled={firstDisabled}
                            icon={<ChevronsLeft size={22} />}
                            onClick={() => onPage(1)}
                        />
                        <PageButton
                            label="Previous"
                            disabled={!state.hasPrev}
                            icon={<ChevronLeft size={22} />}
                            onClick={() => onPage(state.page - 1)}
                        />
                    </span>
                    <span className={styles.pageText} aria-current="page">
                        Page {int(state.page)} of {int(state.pages)}
                    </span>
                    <span className={styles.pagerButtons}>
                        <PageButton
                            label="Next"
                            disabled={!state.hasNext}
                            icon={<ChevronRight size={22} />}
                            onClick={() => onPage(state.page + 1)}
                        />
                        <PageButton
                            label="Last"
                            disabled={lastDisabled}
                            icon={<ChevronsRight size={22} />}
                            onClick={() => onPage(state.pages)}
                        />
                    </span>
                </nav>
            ) : null}
            <span className={styles.results} aria-hidden={results ? undefined : 'true'}>
                {results ? resultText(total) : null}
            </span>
        </div>
    );
}
