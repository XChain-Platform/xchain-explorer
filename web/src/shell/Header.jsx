// Copyright © 2025–2026 Dankest, LLC
// Based on XChain Platform by Dankest, LLC – https://dankest.llc
//
// SPDX-License-Identifier: AGPL-3.0-or-later
//
// This file is part of XChain Platform. Licensed under the GNU Affero
// General Public License v3.0 or later; see LICENSE.md. A commercial
// license (without AGPL source-disclosure terms) is available -
// contact legal@dankest.llc.

import logo from '@xchain-wallet/core/branding/images/xchain-color-750.png';
import { useState } from 'react';
import { NETWORK_LABELS, NETWORKS } from '../api/networks.js';
import { menuLinks } from './menuLinks.js';
import { navIcon } from './navIcons.js';
import { preferredCoin } from './preferences.js';
import { Search } from './Search.jsx';
import { SettingsMenu } from './SettingsMenu.jsx';
import { TopMenu } from './TopMenu.jsx';
import layoutStyles from './layout.module.css';
import styles from './shell.module.css';

function goTo(path) {
    window.history.pushState(null, '', path);
    window.dispatchEvent(new PopStateEvent('popstate'));
}

function canonicalNetworkPath(path) {
    const selected = NETWORKS.find((id) => `/${NETWORK_LABELS[id]}` === path);
    return selected ? `/${selected}` : path;
}

export function Header({
    config = {},
    legacyBase = config.legacyBase || '',
    network,
    coin = null,
    page = null,
    navigate,
    storage,
}) {
    const [menuOpen, setMenuOpen] = useState(false);
    const [searchOpen, setSearchOpen] = useState(false);
    const links = menuLinks({
        legacyBase,
        coin,
        network,
        preferredCoin: preferredCoin(network, storage),
    });
    const navigateTo = (path) => (navigate ?? goTo)(canonicalNetworkPath(path));

    function changeMenuOpen(next) {
        if (next) {
            setSearchOpen(false);
            document.dispatchEvent(new KeyboardEvent('keydown', { key: 'Escape' }));
        }
        setMenuOpen(next);
    }

    return (
        <header className={styles.header}>
            <div className={`${layoutStyles.container} ${styles.headerInner}`}>
                <a
                    className={`${styles.brand} ${searchOpen ? styles.brandHidden : ''}`.trim()}
                    href={links?.home || `/${network}`}
                >
                    <img src={logo} alt="XChain Explorer" className={styles.logo} />
                </a>
                <nav className={styles.navigation} aria-label="Primary navigation">
                    {(links?.nav || []).map((item) => {
                        const active = item.label.toLowerCase() === (
                            page === 'token' ? 'tokens' : page
                        );
                        const Icon = navIcon(item.label);
                        return (
                            <a
                                key={item.label}
                                href={item.href}
                                aria-current={active ? 'page' : undefined}
                            >
                                <Icon aria-hidden="true" />
                                {item.label}
                            </a>
                        );
                    })}
                </nav>
                <TopMenu
                    links={links}
                    menuOpen={menuOpen}
                    onMenuOpenChange={changeMenuOpen}
                />
                <Search
                    network={network}
                    navigate={navigate}
                    phoneOpen={searchOpen}
                    onPhoneOpenChange={setSearchOpen}
                />
                <div
                    className={styles.settingsSlot}
                    onClickCapture={() => {
                        setMenuOpen(false);
                        setSearchOpen(false);
                    }}
                >
                    <SettingsMenu
                        config={config}
                        network={network}
                        navigate={navigateTo}
                        storage={storage}
                    />
                </div>
            </div>
        </header>
    );
}
