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
    createElement,
    useCallback,
    useEffect,
    useLayoutEffect,
    useRef,
    useState,
} from 'react';
import { Tabs } from '@xchain-wallet/core/ui/Tabs.jsx';
import styles from './parts.module.css';
import { hiddenTabIds } from './tabOverflow.js';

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

function ItemIcon({ icon }) {
    return icon
        ? createElement(icon, { size: 16, width: 16, height: 16, 'aria-hidden': true })
        : null;
}

function tabItem(item, counts) {
    const dimmed = countFor(item, counts) === 0;
    return {
        id: itemId(item),
        controls: item.controls,
        icon: <ItemIcon icon={item.icon} />,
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
                        <ItemIcon icon={item.icon} />
                        {labelWithoutCount(item.label)}
                    </button>
                );
            })}
        </div>
    );
}

export function TabBar(props) {
    const {
        items, value, onChange = () => {}, counts = null,
        moreOpen, defaultMoreOpen = false, onMoreOpen = null,
        onMoreOpenChange = null, id, panelId, className = '',
    } = props;
    const [internalOpen, setInternalOpen] = useState(defaultMoreOpen);
    const [hiddenIds, setHiddenIds] = useState([]);
    const stripRef = useRef(null);
    const open = moreOpen ?? internalOpen;
    const hidden = new Set(hiddenIds);
    const overflow = items.filter((item) => hidden.has(itemId(item)));
    const tabs = items.map((item) => tabItem(item, counts));

    const measureOverflow = useCallback(() => {
        const strip = stripRef.current;
        if (!strip) return;
        const tabElements = [...strip.querySelectorAll('[role="tab"]')];
        const stripBounds = strip.getBoundingClientRect();
        const nextHiddenIds = hiddenTabIds({
            viewportLeft: stripBounds.left,
            width: stripBounds.width || strip.clientWidth,
            tabs: tabElements.map((tab, index) => {
                const bounds = tab.getBoundingClientRect();
                return {
                    id: itemId(items[index]),
                    left: bounds.width
                        ? bounds.left
                        : stripBounds.left + tab.offsetLeft - strip.scrollLeft,
                    width: bounds.width || tab.offsetWidth,
                };
            }),
        });
        setHiddenIds((current) => (
            current.length === nextHiddenIds.length
                && current.every((tabId, index) => tabId === nextHiddenIds[index])
                ? current
                : nextHiddenIds
        ));
    }, [items]);

    useLayoutEffect(measureOverflow, [measureOverflow, overflow.length]);

    useEffect(() => {
        const strip = stripRef.current;
        const resizeObserver = typeof ResizeObserver === 'undefined'
            ? null
            : new ResizeObserver(measureOverflow);
        resizeObserver?.observe(strip);
        window.addEventListener('resize', measureOverflow);
        return () => {
            resizeObserver?.disconnect();
            window.removeEventListener('resize', measureOverflow);
        };
    }, [measureOverflow]);

    const setOpen = (nextOpen) => {
        if (moreOpen === undefined) setInternalOpen(nextOpen);
        onMoreOpenChange?.(nextOpen);
        if (nextOpen) onMoreOpen?.();
    };

    const scrollToTab = (nextValue) => {
        const index = items.findIndex((item) => itemId(item) === nextValue);
        const tab = stripRef.current?.querySelectorAll('[role="tab"]')[index];
        tab?.scrollIntoView?.({
            inline: 'nearest',
            block: 'nearest',
            behavior: 'smooth',
        });
    };

    const chooseTab = (nextValue) => {
        setOpen(false);
        onChange(nextValue);
        scrollToTab(nextValue);
    };

    const chooseOverflow = (item) => {
        const nextValue = itemId(item);
        item.onSelect?.(nextValue);
        onChange(nextValue);
        setOpen(false);
        scrollToTab(nextValue);
    };

    return (
        <div className={`${styles.tabsWrap} ${className}`.trim()}>
            <div className={styles.tabsBar}>
                <div className={styles.tabStrip} ref={stripRef} onScroll={measureOverflow}>
                    <Tabs
                        items={tabs}
                        value={value}
                        onChange={chooseTab}
                        id={id}
                        panelId={panelId}
                        className={styles.tabs}
                    />
                </div>
                {overflow.length ? (
                    <button
                        type="button"
                        className={styles.moreButton}
                        aria-haspopup="menu"
                        aria-expanded={open}
                        onClick={() => setOpen(!open)}
                    >
                        More <span aria-hidden="true">▾</span>
                    </button>
                ) : null}
            </div>
            {open && overflow.length
                ? <MoreMenu items={overflow} counts={counts} onChoose={chooseOverflow} />
                : null}
        </div>
    );
}
