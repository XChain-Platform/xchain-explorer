// Copyright © 2025–2026 Dankest, LLC
// Based on XChain Platform by Dankest, LLC – https://dankest.llc
//
// SPDX-License-Identifier: AGPL-3.0-or-later
//
// This file is part of XChain Platform. Licensed under the GNU Affero
// General Public License v3.0 or later; see LICENSE.md. A commercial
// license (without AGPL source-disclosure terms) is available -
// contact legal@dankest.llc.

import { Menu as MenuIcon } from 'lucide-react';
import { useEffect, useId, useRef, useState } from 'react';
import { DATA_MENU } from './dataMenu.js';
import { navIcon } from './navIcons.js';
import styles from './topMenu.module.css';

const PHONE_QUERY = '(max-width: 720px)';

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

function DataColumns({ links, idPrefix }) {
    const HistoryIcon = DATA_MENU.history.icon;

    return (
        <div className={styles.dataContent}>
            <a className={styles.history} href={links.history.href}>
                <HistoryIcon aria-hidden="true" />
                {links.history.label}
            </a>
            <div className={styles.columns}>
                {links.groups.map((group, index) => {
                    const headingId = `${idPrefix}-group-${index}`;
                    const groupData = DATA_MENU.groups[index];
                    const GroupIcon = groupData.icon;
                    return (
                        <section key={group.label} aria-labelledby={headingId}>
                            <h3 id={headingId}>
                                <GroupIcon aria-hidden="true" />
                                {group.label}
                            </h3>
                            <ul>
                                {group.items.map((item, itemIndex) => {
                                    const ItemIcon = groupData.items[itemIndex].icon;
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
        </div>
    );
}

function DesktopMenu({ links }) {
    const [open, setOpen] = useState(false);
    const menuId = useId();
    const DataIcon = navIcon('Data');
    const ApiIcon = navIcon('API');
    const AboutIcon = navIcon('About');

    return (
        <div className={styles.desktopMenu}>
            <button
                type="button"
                className={styles.menuLink}
                aria-expanded={open}
                aria-controls={menuId}
                onClick={() => setOpen((shown) => !shown)}
            >
                <DataIcon aria-hidden="true" />
                Data
            </button>
            <div id={menuId} className={styles.megaMenu} hidden={!open}>
                <DataColumns links={links} idPrefix={menuId} />
            </div>
            <a className={styles.menuLink} href={links.api.href}>
                <ApiIcon aria-hidden="true" />
                {links.api.label}
            </a>
            <a className={styles.menuLink} href={links.about.href}>
                <AboutIcon aria-hidden="true" />
                {links.about.label}
            </a>
        </div>
    );
}

function PhoneMenu({ links, menuOpen, onMenuOpenChange }) {
    const [internalOpen, setInternalOpen] = useState(false);
    const [panelTop, setPanelTop] = useState(0);
    const triggerRef = useRef(null);
    const menuId = useId();
    const DataIcon = navIcon('Data');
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

    const closeFromLink = (event) => {
        if (event.target.closest('a')) setOpen(false);
    };

    return (
        <div className={styles.phoneMenu}>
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
                    <div className={styles.phoneNav}>
                        {links.nav.map((item) => {
                            const Icon = navIcon(item.label);
                            return (
                                <a key={item.label} href={item.href}>
                                    <Icon aria-hidden="true" />
                                    {item.label}
                                </a>
                            );
                        })}
                    </div>
                    <h2 className={styles.dataHeading}>
                        <DataIcon aria-hidden="true" />
                        Data
                    </h2>
                    <DataColumns links={links} idPrefix={menuId} />
                    <div className={styles.phoneMeta}>
                        {[links.api, links.about].map((item) => {
                            const Icon = navIcon(item.label);
                            return (
                                <a key={item.label} href={item.href}>
                                    <Icon aria-hidden="true" />
                                    {item.label}
                                </a>
                            );
                        })}
                    </div>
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
