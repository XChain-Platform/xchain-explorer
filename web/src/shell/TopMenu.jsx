// Copyright © 2025–2026 Dankest, LLC
// Based on XChain Platform by Dankest, LLC – https://dankest.llc
//
// SPDX-License-Identifier: AGPL-3.0-or-later
//
// This file is part of XChain Platform. Licensed under the GNU Affero
// General Public License v3.0 or later; see LICENSE.md. A commercial
// license (without AGPL source-disclosure terms) is available -
// contact legal@dankest.llc.

import { Menu as MenuIcon, Star } from 'lucide-react';
import { useEffect, useId, useLayoutEffect, useRef, useState } from 'react';
import { DATA_MENU } from './dataMenu.js';
import { navIcon } from './navIcons.js';
import { PhoneTaskMenu } from './PhoneTaskMenu.jsx';
import { TASK_MENUS } from './taskMenus.js';
import styles from './topMenu.module.css';
import { useDismiss } from './useDismiss.js';

const PHONE_QUERY = '(max-width: 1199px)';

function phoneMedia() {
    if (typeof window === 'undefined' || typeof window.matchMedia !== 'function') {
        return null;
    }
    return window.matchMedia(PHONE_QUERY);
}

function usePhoneLayout() {
    const [phone, setPhone] = useState(() => phoneMedia()?.matches ?? false);

    useEffect(() => {
        const media = phoneMedia();
        if (media === null) return undefined;

        const update = () => setPhone(media.matches);
        update();
        media.addEventListener?.('change', update);
        return () => media.removeEventListener?.('change', update);
    }, []);

    return phone;
}

function groupIcon(label) {
    if (label === DATA_MENU.history.label) return DATA_MENU.history.icon;
    if (label === 'API') return navIcon('API');
    return DATA_MENU.groups.find((group) => group.label === label).icon;
}

function itemIcon(groupLabel, itemLabel) {
    if (groupLabel === DATA_MENU.history.label) return DATA_MENU.history.icon;
    if (groupLabel === 'API') return navIcon('API');
    return DATA_MENU.groups
        .find((group) => group.label === groupLabel)
        .items.find((item) => item.label === itemLabel).icon;
}

function phoneTaskMenus(menus) {
    return menus.map((menu) => {
        const menuData = TASK_MENUS.find(({ key }) => key === menu.key);
        return {
            ...menu,
            icon: menuData.icon,
            pageCount: menu.columns.flat().reduce(
                (total, group) => total + group.items.length,
                0,
            ),
            featured: menu.featured.map((item, index) => ({
                ...item,
                icon: itemIcon(
                    menuData.featured[index].group,
                    menuData.featured[index].item,
                ),
            })),
            columns: menu.columns.map((column) => column.map((group) => ({
                ...group,
                icon: groupIcon(group.label),
                items: group.items.map((item) => ({
                    ...item,
                    icon: itemIcon(group.label, item.label),
                })),
            }))),
        };
    });
}

function TaskPanel({ menu, menuData, menuId, position }) {
    return (
        <div
            id={menuId}
            className={styles.megaMenu}
            style={{
                '--task-menu-columns': menu.columns.length,
                '--task-menu-left': `${position.left}px`,
                '--task-menu-top': `${position.top}px`,
                '--task-menu-width': `${268 + menu.columns.length * 256}px`,
            }}
        >
            <section className={styles.startHere} aria-labelledby={`${menuId}-start`}>
                <h2 id={`${menuId}-start`}>
                    <Star aria-hidden="true" />
                    Start here
                </h2>
                {menu.featured.map((item, index) => {
                    const featured = menuData.featured[index];
                    const Icon = itemIcon(featured.group, featured.item);
                    return (
                        <a key={item.label} href={item.href}>
                            <Icon aria-hidden="true" />
                            <span>
                                <strong>{item.label}</strong>
                                <small>{item.note}</small>
                            </span>
                        </a>
                    );
                })}
            </section>
            <div className={styles.taskColumns}>
                {menu.columns.map((column, columnIndex) => (
                    <div className={styles.taskColumn} key={`${menu.key}-${columnIndex}`}>
                        {column.map((group, groupIndex) => {
                            if (group.single) {
                                const item = group.items[0];
                                const ItemIcon = itemIcon(group.label, item.label);
                                return (
                                    <a
                                        className={styles.taskSingle}
                                        href={item.href}
                                        key={group.label}
                                    >
                                        <ItemIcon aria-hidden="true" />
                                        {item.label}
                                    </a>
                                );
                            }
                            const GroupIcon = groupIcon(group.label);
                            const headingId = `${menuId}-group-${columnIndex}-${groupIndex}`;
                            return (
                                <section key={group.label} aria-labelledby={headingId}>
                                    <h3 id={headingId}>
                                        <GroupIcon aria-hidden="true" />
                                        {group.label}
                                    </h3>
                                    <ul>
                                        {group.items.map((item) => {
                                            const ItemIcon = itemIcon(group.label, item.label);
                                            return (
                                                <li key={`${item.label}-${item.href}`}>
                                                    <a href={item.href}>
                                                        <ItemIcon aria-hidden="true" />
                                                        {item.label}
                                                    </a>
                                                </li>
                                            );
                                        })}
                                    </ul>
                                </section>
                            );
                        })}
                    </div>
                ))}
            </div>
        </div>
    );
}

function DesktopMenu({ links }) {
    const [openKey, setOpenKey] = useState(null);
    const [panelPosition, setPanelPosition] = useState({ left: 16, top: 0 });
    const idPrefix = useId();
    const menuRef = useRef(null);
    const buttonRefs = useRef(new Map());
    const openIndex = TASK_MENUS.findIndex(({ key }) => key === openKey);
    const AboutIcon = navIcon('About');

    useDismiss(openKey !== null, () => setOpenKey(null), [menuRef]);

    const closeFromLink = (event) => {
        if (event.target.closest('a')) setOpenKey(null);
    };

    useLayoutEffect(() => {
        if (openIndex < 0) return undefined;

        const positionPanel = () => {
            const button = buttonRefs.current.get(openKey);
            if (!button) return;

            const rect = button.getBoundingClientRect();
            const width = Math.min(
                window.innerWidth - 32,
                268 + links.menus[openIndex].columns.length * 256,
            );
            const maxLeft = window.innerWidth - 16 - width;
            setPanelPosition({
                left: Math.max(16, Math.min(rect.left, maxLeft)),
                top: rect.bottom + 8,
            });
        };

        positionPanel();
        window.addEventListener('resize', positionPanel);
        return () => window.removeEventListener('resize', positionPanel);
    }, [links.menus, openIndex, openKey]);

    return (
        <div ref={menuRef} className={styles.desktopMenu} onClick={closeFromLink}>
            {TASK_MENUS.map((menu) => {
                const Icon = menu.icon;
                const menuId = `${idPrefix}-${menu.key}`;
                return (
                    <button
                        key={menu.key}
                        ref={(button) => {
                            if (button) buttonRefs.current.set(menu.key, button);
                            else buttonRefs.current.delete(menu.key);
                        }}
                        type="button"
                        className={styles.menuLink}
                        aria-expanded={openKey === menu.key}
                        aria-controls={menuId}
                        onClick={() => setOpenKey((shown) => (
                            shown === menu.key ? null : menu.key
                        ))}
                    >
                        <Icon aria-hidden="true" />
                        {menu.label}
                    </button>
                );
            })}
            <a className={styles.menuLink} href={links.about.href}>
                <AboutIcon aria-hidden="true" />
                {links.about.label}
            </a>
            {openIndex >= 0 && (
                <TaskPanel
                    menu={links.menus[openIndex]}
                    menuData={TASK_MENUS[openIndex]}
                    menuId={`${idPrefix}-${openKey}`}
                    position={panelPosition}
                />
            )}
        </div>
    );
}

function PhoneMenu({ links, menuOpen, onMenuOpenChange }) {
    const [internalOpen, setInternalOpen] = useState(false);
    const [panelTop, setPanelTop] = useState(0);
    const menuRef = useRef(null);
    const triggerRef = useRef(null);
    const menuId = useId();
    const controlled = typeof menuOpen === 'boolean';
    const open = controlled ? menuOpen : internalOpen;

    useEffect(() => {
        if (!open) return;
        const trigger = triggerRef.current;
        const anchor = trigger?.closest('header') || trigger;
        setPanelTop(anchor?.getBoundingClientRect().bottom ?? 0);
    }, [open]);

    const setOpen = (next) => {
        if (next) {
            const trigger = triggerRef.current;
            const anchor = trigger?.closest('header') || trigger;
            setPanelTop(anchor?.getBoundingClientRect().bottom ?? 0);
        }
        if (!controlled) setInternalOpen(next);
        onMenuOpenChange?.(next);
    };

    useDismiss(open, () => setOpen(false), [menuRef]);

    const closeFromLink = (event) => {
        if (event.target.closest('a')) setOpen(false);
    };

    return (
        <div ref={menuRef} className={styles.phoneMenu}>
            <button
                ref={triggerRef}
                type="button"
                className={styles.phoneTrigger}
                aria-label="Menu"
                aria-expanded={open}
                aria-controls={menuId}
                onClick={() => setOpen(!open)}
            >
                <MenuIcon aria-hidden="true" />
            </button>
            {open && (
                <nav
                    id={menuId}
                    className={styles.phoneDropdown}
                    aria-label="Menu links"
                    style={{ '--phone-menu-top': `${panelTop}px` }}
                    onClick={closeFromLink}
                >
                    <PhoneTaskMenu menus={phoneTaskMenus(links.menus)} about={links.about} />
                </nav>
            )}
        </div>
    );
}

export function TopMenu({ links, menuOpen, onMenuOpenChange }) {
    const phone = usePhoneLayout();
    if (!links) return null;

    return phone ? (
        <PhoneMenu
            links={links}
            menuOpen={menuOpen}
            onMenuOpenChange={onMenuOpenChange}
        />
    ) : <DesktopMenu links={links} />;
}
