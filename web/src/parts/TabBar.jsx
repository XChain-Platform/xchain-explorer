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
    useId,
    useLayoutEffect,
    useRef,
    useState,
} from 'react';
import { LayoutGrid } from 'lucide-react';
import { MorePanel } from './MorePanel.jsx';
import { useDragScroll } from './useDragScroll.js';
import styles from './parts.module.css';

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

function tabItem(item, counts, showCounts) {
    const count = countFor(item, counts);
    const dimmed = count === 0;
    return {
        id: itemId(item),
        controls: item.controls,
        icon: <ItemIcon icon={item.icon} />,
        label: (
            <span className={dimmed ? styles.dimmed : undefined}>
                {labelWithoutCount(item.label)}
                {showCounts && count !== null ? <span aria-hidden="true"> {count.toLocaleString()}</span> : null}
            </span>
        ),
    };
}

export function readStripGeometry(container, tabs) {
    const stripBounds = container.getBoundingClientRect();
    const tablist = tabs[0]?.closest('[role="tablist"]');
    const tablistBounds = tablist?.getBoundingClientRect();
    const tablistLeft = tablistBounds?.width
        ? tablistBounds.left - stripBounds.left + container.scrollLeft
        : tablist?.offsetLeft ?? 0;

    return {
        scrollLeft: container.scrollLeft,
        viewportLeft: container.scrollLeft,
        width: container.clientWidth,
        tabs: tabs.map((tab) => {
            const bounds = tab.getBoundingClientRect();
            return {
                left: bounds.width
                    ? bounds.left - stripBounds.left + container.scrollLeft
                    : tablistLeft + tab.offsetLeft,
                width: bounds.width || tab.offsetWidth,
            };
        }),
    };
}

export function isTabClear(strip, tab) {
    const stripBounds = strip.getBoundingClientRect();
    const tabBounds = tab.getBoundingClientRect();
    const stripRight = stripBounds.right ?? stripBounds.left + stripBounds.width;
    const tabRight = tabBounds.right ?? tabBounds.left + tabBounds.width;
    const startInset = strip.dataset.overflowStart === 'true' ? 24 : 0;
    const endInset = strip.dataset.overflowEnd === 'true' ? 24 : 0;

    return tabBounds.left >= stripBounds.left + startInset
        && tabRight <= stripRight - endInset;
}

export function TabBar(props) {
    const {
        items, value, onChange = () => {}, counts = null, showCounts = false, moreCounts = true,
        moreOpen, defaultMoreOpen = false, onMoreOpen = null,
        onMoreOpenChange = null, id, label, panelId, className = '',
    } = props;
    const [internalOpen, setInternalOpen] = useState(defaultMoreOpen);
    const [overflow, setOverflow] = useState({ start: false, end: false });
    const stripRef = useRef(null);
    const localValueRef = useRef(null);
    const generatedId = useId();
    const open = moreOpen ?? internalOpen;
    const tabsId = id ?? generatedId;
    const tabs = items.map((item) => tabItem(item, counts, showCounts));
    const panelItems = items.map((item) => ({
        ...item,
        id: itemId(item),
        icon: item.icon,
        label: labelWithoutCount(item.label),
    }));

    useDragScroll(stripRef);

    const measureOverflow = useCallback(() => {
        const strip = stripRef.current;
        if (!strip) return;
        const tabElements = [...strip.querySelectorAll('[role="tab"]')];
        const geometry = readStripGeometry(strip, tabElements);
        const viewportRight = geometry.viewportLeft + geometry.width;
        const next = {
            start: geometry.tabs.some((tab) => tab.left < geometry.viewportLeft - 1),
            end: geometry.tabs.some((tab) => tab.left + tab.width > viewportRight + 1),
        };
        setOverflow((current) => (
            current.start === next.start && current.end === next.end ? current : next
        ));
    }, []);

    useLayoutEffect(measureOverflow, [items, measureOverflow]);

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

    const scrollToTab = useCallback((nextValue, behavior = 'smooth') => {
        const index = items.findIndex((item) => itemId(item) === nextValue);
        const strip = stripRef.current;
        const tabElements = [...(strip?.querySelectorAll('[role="tab"]') ?? [])];
        const tab = tabElements[index];
        if (!strip || !tab) return;

        if (typeof tab.scrollIntoView === 'function') {
            tab.scrollIntoView({ inline: 'center', block: 'nearest', behavior });
        } else if (typeof strip.scrollTo === 'function') {
            const geometry = readStripGeometry(strip, tabElements);
            const selected = geometry.tabs[index];
            const left = Math.max(0, selected.left - (geometry.width - selected.width) / 2);
            strip.scrollTo({ left, behavior });
        }
    }, [items]);

    useLayoutEffect(() => {
        if (localValueRef.current === value) {
            localValueRef.current = null;
            return;
        }

        localValueRef.current = null;
        const index = items.findIndex((item) => itemId(item) === value);
        const strip = stripRef.current;
        const tab = strip?.querySelectorAll('[role="tab"]')[index];
        if (strip && tab && !isTabClear(strip, tab)) scrollToTab(value, 'auto');
    }, [items, scrollToTab, value]);

    const chooseTab = (nextValue, tab) => {
        setOpen(false);
        localValueRef.current = nextValue;
        onChange(nextValue);
        const strip = stripRef.current;
        if (strip && tab && !isTabClear(strip, tab)) scrollToTab(nextValue);
    };

    const chooseFromMore = (item) => {
        const nextValue = itemId(item);
        item.onSelect?.(nextValue);
        localValueRef.current = nextValue;
        onChange(nextValue);
        setOpen(false);
        scrollToTab(nextValue);
    };

    const onTabKeyDown = (event, index) => {
        let nextIndex;
        if (event.key === 'ArrowRight' || event.key === 'ArrowDown') {
            nextIndex = (index + 1) % tabs.length;
        } else if (event.key === 'ArrowLeft' || event.key === 'ArrowUp') {
            nextIndex = (index - 1 + tabs.length) % tabs.length;
        } else if (event.key === 'Home') {
            nextIndex = 0;
        } else if (event.key === 'End') {
            nextIndex = tabs.length - 1;
        } else {
            return;
        }

        event.preventDefault();
        const nextTab = event.currentTarget.parentElement.children[nextIndex];
        chooseTab(tabs[nextIndex].id, nextTab);
        nextTab.focus();
    };

    return (
        <div
            className={`${styles.tabsWrap} ${className}`.trim()}
            data-first-active={items.length > 0 && value === itemId(items[0]) && !overflow.start}
        >
            <div className={styles.tabsBar}>
                <div
                    className={styles.tabStrip}
                    ref={stripRef}
                    onScroll={measureOverflow}
                    data-overflow-start={overflow.start}
                    data-overflow-end={overflow.end}
                >
                    <div role="tablist" id={tabsId} aria-label={label} className={styles.tabs}>
                        {tabs.map((tab, index) => {
                            const item = items[index];
                            const selected = tab.id === value;
                            const controls = tab.controls
                                ?? (typeof panelId === 'function' ? panelId(item) : panelId);
                            return (
                                <button
                                    type="button"
                                    role="tab"
                                    id={`${tabsId}-tab-${tab.id}`}
                                    aria-selected={selected}
                                    aria-controls={controls}
                                    tabIndex={selected ? 0 : -1}
                                    key={tab.id}
                                    onClick={(event) => chooseTab(tab.id, event.currentTarget)}
                                    onKeyDown={(event) => onTabKeyDown(event, index)}
                                >
                                    <span aria-hidden="true">{tab.icon}</span>
                                    <span>{tab.label}</span>
                                </button>
                            );
                        })}
                    </div>
                </div>
                <button
                    type="button"
                    className={styles.moreButton}
                    aria-label="More"
                    aria-haspopup="dialog"
                    aria-expanded={open}
                    title="More tabs"
                    onClick={() => setOpen(!open)}
                >
                    <LayoutGrid size={18} aria-hidden="true" />
                </button>
            </div>
            {open ? (
                <div className={styles.moreMenu}>
                    <MorePanel
                        items={panelItems}
                        value={value}
                        counts={moreCounts ? counts : null}
                        onChoose={chooseFromMore}
                        onClose={() => setOpen(false)}
                    />
                </div>
            ) : null}
        </div>
    );
}
