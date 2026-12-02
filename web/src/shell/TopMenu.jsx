// Copyright © 2025–2026 Dankest, LLC
// Based on XChain Platform by Dankest, LLC – https://dankest.llc
//
// SPDX-License-Identifier: AGPL-3.0-or-later
//
// This file is part of XChain Platform. Licensed under the GNU Affero
// General Public License v3.0 or later; see LICENSE.md. A commercial
// license (without AGPL source-disclosure terms) is available -
// contact legal@dankest.llc.

import { useEffect, useId, useState } from 'react';
import { DATA_MENU } from './dataMenu.js';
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

    return (
        <div className={styles.desktopMenu}>
            <button
                type="button"
                className={styles.menuLink}
                aria-expanded={open}
                aria-controls={menuId}
                onClick={() => setOpen((shown) => !shown)}
            >
                Data
            </button>
            <div id={menuId} className={styles.megaMenu} hidden={!open}>
                <DataColumns links={links} idPrefix={menuId} />
            </div>
            <a className={styles.menuLink} href={links.api.href}>{links.api.label}</a>
            <a className={styles.menuLink} href={links.about.href}>{links.about.label}</a>
        </div>
    );
}

function PhoneMenu({ links }) {
    const [open, setOpen] = useState(false);
    const sheetId = useId();

    return (
        <div className={styles.phoneMenu}>
            <button
                type="button"
                className={styles.phoneTrigger}
                aria-expanded={open}
                aria-controls={sheetId}
                onClick={() => setOpen(true)}
            >
                Menu
            </button>
            {open && (
                <>
                    <button
                        type="button"
                        className={styles.backdrop}
                        aria-label="Close menu"
                        onClick={() => setOpen(false)}
                    />
                    <section
                        id={sheetId}
                        className={styles.sheet}
                        role="dialog"
                        aria-modal="true"
                        aria-labelledby={`${sheetId}-title`}
                    >
                        <div className={styles.sheetHeader}>
                            <h2 id={`${sheetId}-title`}>Menu</h2>
                            <button type="button" onClick={() => setOpen(false)}>Close</button>
                        </div>
                        <nav className={styles.sheetBody} aria-label="Menu links">
                            <div className={styles.phoneNav}>
                                {links.nav.map((item) => (
                                    <a key={item.label} href={item.href}>{item.label}</a>
                                ))}
                            </div>
                            <h2 className={styles.dataHeading}>Data</h2>
                            <DataColumns links={links} idPrefix={sheetId} />
                            <div className={styles.phoneMeta}>
                                <a href={links.api.href}>{links.api.label}</a>
                                <a href={links.about.href}>{links.about.label}</a>
                            </div>
                        </nav>
                    </section>
                </>
            )}
        </div>
    );
}

export function TopMenu({ links }) {
    const phone = usePhoneLayout();
    if (!links) return null;

    return phone ? <PhoneMenu links={links} /> : <DesktopMenu links={links} />;
}
