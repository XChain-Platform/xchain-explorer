// Copyright © 2025–2026 Dankest, LLC
// Based on XChain Platform by Dankest, LLC – https://dankest.llc
//
// SPDX-License-Identifier: AGPL-3.0-or-later
//
// This file is part of XChain Platform. Licensed under the GNU Affero
// General Public License v3.0 or later; see LICENSE.md. A commercial
// license (without AGPL source-disclosure terms) is available -
// contact legal@dankest.llc.

import { ChevronDown, ChevronRight, LayoutGrid } from 'lucide-react';
import { useId, useState } from 'react';
import { navIcon } from './navIcons.js';
import styles from './phoneTaskMenu.module.css';

function MenuItems({ items, label }) {
    return (
        <ul className={styles.itemGrid} aria-label={label}>
            {items.map((item) => {
                const ItemIcon = item.icon;
                return (
                    <li key={`${item.label}-${item.href}`}>
                        <a href={item.href}>
                            <ItemIcon aria-hidden="true" />
                            <span>{item.label}</span>
                        </a>
                    </li>
                );
            })}
        </ul>
    );
}

function MenuGroups({ menu }) {
    return (
        <div className={styles.groups}>
            {menu.columns.flat().map((group) => {
                const GroupIcon = group.icon;
                return (
                    <div className={styles.group} key={group.label}>
                        {!group.single && (
                            <h3>
                                <GroupIcon aria-hidden="true" />
                                {group.label}
                            </h3>
                        )}
                        <MenuItems items={group.items} label={`${group.label} pages`} />
                    </div>
                );
            })}
        </div>
    );
}

function TaskMenuSection({ menu, expanded, onToggle, idPrefix }) {
    const headingId = `${idPrefix}-${menu.key}-heading`;
    const panelId = `${idPrefix}-${menu.key}-pages`;
    const MenuIcon = menu.icon;

    return (
        <section className={styles.section} aria-labelledby={headingId}>
            <h2 id={headingId}>
                <span className={styles.headingIcon}>
                    <MenuIcon aria-hidden="true" />
                </span>
                {menu.label}
            </h2>
            <ul className={styles.featuredGrid} aria-label={`${menu.label} Start here`}>
                {menu.featured.map((item) => {
                    const ItemIcon = item.icon;
                    return (
                        <li key={`${item.label}-${item.href}`}>
                            <a className={styles.featuredTile} href={item.href}>
                                <ItemIcon aria-hidden="true" />
                                <strong>{item.label}</strong>
                                <small>{item.note}</small>
                            </a>
                        </li>
                    );
                })}
            </ul>
            <button
                type="button"
                className={styles.allPages}
                aria-expanded={expanded}
                aria-controls={panelId}
                onClick={onToggle}
            >
                <LayoutGrid aria-hidden="true" />
                <span>All {menu.pageCount} {menu.label} pages</span>
                <ChevronDown className={styles.chevron} aria-hidden="true" />
            </button>
            {expanded && (
                <div id={panelId} className={styles.expandedPages}>
                    <MenuGroups menu={menu} />
                </div>
            )}
        </section>
    );
}

export function PhoneTaskMenu({ menus, about }) {
    const [openMenu, setOpenMenu] = useState(null);
    const idPrefix = useId();
    const AboutIcon = about.icon || navIcon('About');

    return (
        <div className={styles.menu}>
            {menus.map((menu) => (
                <TaskMenuSection
                    key={menu.key}
                    menu={menu}
                    expanded={openMenu === menu.key}
                    onToggle={() => setOpenMenu((current) => (
                        current === menu.key ? null : menu.key
                    ))}
                    idPrefix={idPrefix}
                />
            ))}
            <a className={styles.about} href={about.href}>
                <AboutIcon aria-hidden="true" />
                <span>{about.label}</span>
                <ChevronRight className={styles.aboutArrow} aria-hidden="true" />
            </a>
        </div>
    );
}
