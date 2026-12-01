// Copyright © 2025–2026 Dankest, LLC
// Based on XChain Platform by Dankest, LLC – https://dankest.llc
//
// SPDX-License-Identifier: AGPL-3.0-or-later
//
// This file is part of XChain Platform. Licensed under the GNU Affero
// General Public License v3.0 or later; see LICENSE.md. A commercial
// license (without AGPL source-disclosure terms) is available -
// contact legal@dankest.llc.

import { useState } from 'react';
import { Tabs } from '@xchain-wallet/core/ui/Tabs.jsx';
import styles from './parts.module.css';

const MORE_ID = '__more__';

function itemId(item) {
    return item.id ?? item.key;
}

function labelWithoutCount(label) {
    if (typeof label !== 'string') return label;
    return label.replace(/\s*\(?[\d,]+\)?\s*$/, '').trim();
}

function countFor(item, counts) {
    const count = item.count ?? counts?.[itemId(item)];
    return Number.isFinite(Number(count)) ? Number(count) : null;
}

function tabItem(item, counts) {
    const dimmed = countFor(item, counts) === 0;
    return {
        id: itemId(item),
        controls: item.controls,
        label: (
            <span className={dimmed ? styles.dimmed : undefined}>
                {labelWithoutCount(item.label)}
            </span>
        ),
    };
}

function MoreMenu({ items, counts, onChoose }) {
    return (
        <div className={styles.moreMenu} role="menu" aria-label="More tabs">
            {items.map((item) => {
                const dimmed = countFor(item, counts) === 0;
                return (
                    <button
                        type="button"
                        role="menuitem"
                        className={`${styles.moreItem} ${dimmed ? styles.dimmed : ''}`.trim()}
                        key={itemId(item)}
                        onClick={() => onChoose(item)}
                    >
                        {labelWithoutCount(item.label)}
                    </button>
                );
            })}
        </div>
    );
}

export function TabBar(props) {
    const {
        items, value, onChange = () => {}, visible = 7, counts = null,
        moreOpen, defaultMoreOpen = false, onMoreOpen = null,
        onMoreOpenChange = null, id, panelId, className = '',
    } = props;
    const [internalOpen, setInternalOpen] = useState(defaultMoreOpen);
    const open = moreOpen ?? internalOpen;
    const shown = items.slice(0, visible);
    const overflow = items.slice(visible);
    const selectedInOverflow = overflow.some((item) => itemId(item) === value);
    const tabs = shown.map((item) => tabItem(item, counts));

    if (overflow.length) {
        tabs.push({ id: MORE_ID, label: <span>More <span aria-hidden="true">▾</span></span> });
    }

    const setOpen = (nextOpen) => {
        if (moreOpen === undefined) setInternalOpen(nextOpen);
        onMoreOpenChange?.(nextOpen);
        if (nextOpen) onMoreOpen?.();
    };

    const chooseTab = (nextValue) => {
        if (nextValue === MORE_ID) {
            setOpen(!open);
            return;
        }
        setOpen(false);
        onChange(nextValue);
    };

    const chooseOverflow = (item) => {
        const nextValue = itemId(item);
        item.onSelect?.(nextValue);
        onChange(nextValue);
        setOpen(false);
    };

    return (
        <div className={`${styles.tabsWrap} ${className}`.trim()}>
            <Tabs
                items={tabs}
                value={selectedInOverflow ? MORE_ID : value}
                onChange={chooseTab}
                id={id}
                panelId={panelId}
                className={styles.tabs}
            />
            {open && overflow.length
                ? <MoreMenu items={overflow} counts={counts} onChoose={chooseOverflow} />
                : null}
        </div>
    );
}
