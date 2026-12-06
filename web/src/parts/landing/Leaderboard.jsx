// Copyright © 2025–2026 Dankest, LLC
// Based on XChain Platform by Dankest, LLC – https://dankest.llc
//
// SPDX-License-Identifier: AGPL-3.0-or-later
//
// This file is part of XChain Platform. Licensed under the GNU Affero
// General Public License v3.0 or later; see LICENSE.md. A commercial
// license (without AGPL source-disclosure terms) is available -
// contact legal@dankest.llc.

import { createElement, useId, useRef, useState } from 'react';
import { Card } from '../Card.jsx';
import { DataTable } from '../DataTable.jsx';
import { useDragScroll } from '../useDragScroll.js';
import partStyles from '../parts.module.css';
import tableStyles from '../dataTable.module.css';
import styles from './leaderboard.module.css';

function Icon({ icon, size }) {
    return icon
        ? createElement(icon, { size, width: size, height: size, 'aria-hidden': true })
        : null;
}

function selectedTab(tabs, selectedId) {
    return tabs.find((tab) => tab.id === selectedId) ?? tabs[0] ?? null;
}

function tableColumn(column) {
    return {
        ...column,
        label: (
            <span className={column.desktopOnly ? styles.desktopOnly : undefined}>
                {column.label}
            </span>
        ),
        render(row, rowIndex) {
            const value = column.render ? column.render(row, rowIndex) : row[column.key];
            return (
                <span className={column.desktopOnly ? styles.desktopOnly : undefined}>
                    <span className={styles.cellMain}>{value}</span>
                    {column.subline ? (
                        <span className={styles.subline}>{column.subline(row)}</span>
                    ) : null}
                </span>
            );
        },
    };
}

function BoardTable({ columns, rows, rowKey, emptyText }) {
    if (rows === null) {
        return <p className={styles.status} aria-busy="true">Loading</p>;
    }
    if (rows.length === 0) return <p className={styles.status}>{emptyText}</p>;

    return (
        <DataTable
            className={`${tableStyles.fixed} ${styles.table}`}
            columns={columns.map(tableColumn)}
            rows={rows}
            rowKey={rowKey}
        />
    );
}

function PreviewRows({ tab, previewCount, rowKey, emptyText }) {
    if (tab.rows === null) {
        return <p className={styles.previewStatus} aria-busy="true">Loading</p>;
    }
    if (tab.rows.length === 0) return <p className={styles.previewStatus}>{emptyText}</p>;

    return (
        <ol className={styles.previewRows}>
            {tab.rows.slice(0, previewCount).map((row, index) => (
                <li className={styles.previewRow} key={rowKey(row, index)}>
                    <span className={styles.rank}>{index + 1}</span>
                    <span className={styles.previewIdentity}>
                        <span className={styles.previewPrimary}>{tab.preview.primary(row)}</span>
                        <span className={styles.previewSecondary}>{tab.preview.secondary(row)}</span>
                    </span>
                    <span className={styles.previewValue}>{tab.preview.value(row)}</span>
                </li>
            ))}
        </ol>
    );
}

export function leaderBarPercent(value, max, scale = 'linear') {
    const numericValue = Number(value);
    const numericMax = Number(max);
    if (!Number.isFinite(numericValue) || !Number.isFinite(numericMax)
        || numericValue <= 0 || numericMax <= 0) return 0;

    const ratio = scale === 'log'
        ? Math.log10(numericValue + 1) / Math.log10(numericMax + 1)
        : numericValue / numericMax;
    const percent = Math.min(100, Math.max(0, ratio * 100));
    return Math.max(2, percent);
}

function LeaderBar({ value, max, scale = 'linear', color, label }) {
    const percent = leaderBarPercent(value, max, scale);
    return (
        <span className={styles.leaderBar}>
            <span className={styles.leaderTrack} aria-hidden="true">
                <span
                    className={styles.leaderFill}
                    style={{ width: `${percent}%`, background: color }}
                />
            </span>
            <strong className={styles.leaderLabel}>{label}</strong>
        </span>
    );
}

function Leaderboard({
    label,
    tabs,
    initialTab = tabs[0]?.id,
    activeTab,
    onTabChange = () => {},
    emptyText = 'No entries',
    previewCount = 3,
    rowKey = (row, index) => index,
}) {
    const [internalTab, setInternalTab] = useState(initialTab);
    const boardRef = useRef(null);
    const stripRef = useRef(null);
    const generatedId = useId();
    const controlled = activeTab !== undefined;
    const active = selectedTab(tabs, controlled ? activeTab : internalTab);
    const activeIndex = active ? tabs.indexOf(active) : -1;
    const panelId = `${generatedId}-panel`;

    useDragScroll(stripRef);

    const chooseTab = (id) => {
        if (!controlled) setInternalTab(id);
        onTabChange(id);
    };

    const onTabKeyDown = (event, index) => {
        if (event.key !== 'ArrowLeft' && event.key !== 'ArrowRight') return;
        event.preventDefault();
        const offset = event.key === 'ArrowRight' ? 1 : -1;
        const nextIndex = (index + offset + tabs.length) % tabs.length;
        chooseTab(tabs[nextIndex].id);
        event.currentTarget.parentElement.children[nextIndex]?.focus();
    };

    const openBoard = (id) => {
        chooseTab(id);
        boardRef.current?.scrollIntoView?.({ block: 'start' });
    };

    return (
        <div className={styles.root}>
            <div ref={boardRef}>
                <Card className={styles.boardCard}>
                    <div className={styles.tabStrip} ref={stripRef}>
                        <div className={styles.tabs} role="tablist" aria-label={label}>
                            {tabs.map((tab, index) => {
                                const selected = tab === active;
                                return (
                                    <button
                                        type="button"
                                        role="tab"
                                        id={`${generatedId}-tab-${index}`}
                                        aria-controls={panelId}
                                        aria-selected={selected}
                                        tabIndex={selected ? 0 : -1}
                                        key={tab.id}
                                        onClick={() => chooseTab(tab.id)}
                                        onKeyDown={(event) => onTabKeyDown(event, index)}
                                    >
                                        <Icon icon={tab.icon} size={16} />
                                        <span>{tab.label}</span>
                                    </button>
                                );
                            })}
                        </div>
                    </div>
                    {active ? (
                        <div
                            className={styles.boardPanel}
                            role="tabpanel"
                            id={panelId}
                            aria-labelledby={`${generatedId}-tab-${activeIndex}`}
                        >
                            <h2 className={styles.boardTitle}>
                                <Icon icon={active.icon} size={20} />
                                <span>{active.title}</span>
                            </h2>
                            <p className={styles.definition}>{active.definition}</p>
                            <BoardTable
                                columns={active.columns}
                                rows={active.rows}
                                rowKey={rowKey}
                                emptyText={emptyText}
                            />
                        </div>
                    ) : null}
                </Card>
            </div>
            <div className={styles.previewGrid}>
                {tabs.filter((tab) => tab.preview && tab !== active).map((tab) => (
                    <Card className={styles.previewCard} key={tab.id}>
                        <div className={styles.previewHead}>
                            <h3 className={styles.previewTitle}>
                                <Icon icon={tab.icon} size={18} />
                                <span>{tab.label}</span>
                            </h3>
                            <button
                                className={partStyles.viewButton}
                                type="button"
                                onClick={() => openBoard(tab.id)}
                            >
                                Open board
                            </button>
                        </div>
                        <p className={styles.definition}>{tab.definition}</p>
                        <PreviewRows
                            tab={tab}
                            previewCount={previewCount}
                            rowKey={rowKey}
                            emptyText={emptyText}
                        />
                    </Card>
                ))}
            </div>
        </div>
    );
}

export { LeaderBar, Leaderboard };
