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
import { MorePanel } from './MorePanel.jsx';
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

export function TabBar(props) {
    const {
        items, value, onChange = () => {}, counts = null,
        moreOpen, defaultMoreOpen = false, onMoreOpen = null,
        onMoreOpenChange = null, id, panelId, className = '',
    } = props;
    const [internalOpen, setInternalOpen] = useState(defaultMoreOpen);
    const [overflow, setOverflow] = useState({ start: false, end: false });
    const stripRef = useRef(null);
    const open = moreOpen ?? internalOpen;
    const tabs = items.map((item) => tabItem(item, counts));
    const panelItems = items.map((item) => ({
        ...item,
        id: itemId(item),
        label: labelWithoutCount(item.label),
    }));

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
        scrollToTab(value, 'auto');
    }, [scrollToTab, value]);

    const chooseTab = (nextValue) => {
        setOpen(false);
        onChange(nextValue);
        scrollToTab(nextValue);
    };

    const chooseFromMore = (item) => {
        const nextValue = itemId(item);
        item.onSelect?.(nextValue);
        onChange(nextValue);
        setOpen(false);
        scrollToTab(nextValue);
    };

    return (
        <div className={`${styles.tabsWrap} ${className}`.trim()}>
            <div className={styles.tabsBar}>
                <div
                    className={styles.tabStrip}
                    ref={stripRef}
                    onScroll={measureOverflow}
                    data-overflow-start={overflow.start}
                    data-overflow-end={overflow.end}
                >
                    <Tabs
                        items={tabs}
                        value={value}
                        onChange={chooseTab}
                        id={id}
                        panelId={panelId}
                        className={styles.tabs}
                    />
                </div>
                <button
                    type="button"
                    className={styles.moreButton}
                    aria-haspopup="dialog"
                    aria-expanded={open}
                    onClick={() => setOpen(!open)}
                >
                    More <span aria-hidden="true">▾</span>
                </button>
            </div>
            {open ? (
                <div className={styles.moreMenu}>
                    <MorePanel
                        items={panelItems}
                        value={value}
                        counts={counts}
                        onChoose={chooseFromMore}
                        onClose={() => setOpen(false)}
                    />
                </div>
            ) : null}
        </div>
    );
}
