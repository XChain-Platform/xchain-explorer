// Copyright © 2025–2026 Dankest, LLC
// Based on XChain Platform by Dankest, LLC – https://dankest.llc
//
// SPDX-License-Identifier: AGPL-3.0-or-later
//
// This file is part of XChain Platform. Licensed under the GNU Affero
// General Public License v3.0 or later; see LICENSE.md. A commercial
// license (without AGPL source-disclosure terms) is available -
// contact legal@dankest.llc.

import { createElement, useEffect, useRef, useState } from 'react';
import styles from './morePanel.module.css';

function ItemIcon({ icon }) {
    return icon
        ? createElement(icon, { size: 18, width: 18, height: 18, 'aria-hidden': true })
        : null;
}

function groupedItems(items) {
    const groups = new Map();

    items.forEach((item) => {
        const groupId = item.group ?? '';
        if (!groups.has(groupId)) {
            groups.set(groupId, {
                id: groupId,
                label: item.groupLabel ?? '',
                icon: item.groupIcon,
                items: [],
            });
        }
        groups.get(groupId).items.push(item);
    });

    return [...groups.values()];
}

function hasCount(counts, id) {
    return counts != null && Object.prototype.hasOwnProperty.call(counts, id);
}

export function MorePanel({
    items,
    value,
    counts = null,
    onChoose,
    onClose,
}) {
    const [query, setQuery] = useState('');
    const inputRef = useRef(null);
    const matches = items.filter((item) => (
        item.label.toLocaleLowerCase().includes(query.toLocaleLowerCase())
    ));
    const columns = Math.min(3, Math.max(1, groupedItems(items).length));
    const groups = groupedItems(matches);

    useEffect(() => {
        inputRef.current?.focus();
    }, []);

    function handleKeyDown(event) {
        if (event.key === 'Escape') {
            event.preventDefault();
            onClose();
            return;
        }

        if (event.key === 'Enter' && event.target === inputRef.current && matches.length > 0) {
            event.preventDefault();
            onChoose(matches[0]);
        }
    }

    return (
        <div
            className={styles.panel}
            role="dialog"
            aria-label="All sections"
            data-columns={columns}
            style={{ '--more-columns': columns }}
            onKeyDown={handleKeyDown}
        >
            <input
                ref={inputRef}
                className={styles.find}
                type="search"
                aria-label="Find a section"
                placeholder="Find a section"
                value={query}
                onChange={(event) => setQuery(event.target.value)}
            />
            <div className={styles.groups}>
                {groups.map((group, index) => (
                    <section className={styles.group} key={`${group.id || 'ungrouped'}-${index}`}>
                        {group.label || group.icon ? (
                            <div className={styles.groupLabel}>
                                <ItemIcon icon={group.icon} />
                                {group.label ? <span>{group.label}</span> : null}
                            </div>
                        ) : null}
                        <div className={styles.items}>
                            {group.items.map((item) => {
                                const showCount = hasCount(counts, item.id);
                                const count = showCount ? counts[item.id] : null;
                                const dimmed = showCount && Number(count) === 0;
                                const current = item.id === value;

                                return (
                                    <button
                                        type="button"
                                        className={[
                                            styles.item,
                                            current ? styles.current : '',
                                            dimmed ? styles.dimmed : '',
                                        ].filter(Boolean).join(' ')}
                                        key={item.id}
                                        aria-current={current ? 'page' : undefined}
                                        onClick={() => onChoose(item)}
                                    >
                                        <span className={styles.itemIcon}>
                                            <ItemIcon icon={item.icon} />
                                        </span>
                                        <span className={styles.itemLabel}>{item.label}</span>
                                        {showCount ? (
                                            <span className={styles.count}>{count}</span>
                                        ) : null}
                                    </button>
                                );
                            })}
                        </div>
                    </section>
                ))}
            </div>
        </div>
    );
}
