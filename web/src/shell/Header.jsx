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
import { menuLinks } from './menuLinks.js';
import { NetworkSwitch } from './NetworkSwitch.jsx';
import { Search } from './Search.jsx';
import { TopMenu } from './TopMenu.jsx';
import layoutStyles from './layout.module.css';
import styles from './shell.module.css';

export function Header({
    config = {},
    legacyBase = config.legacyBase || '',
    network,
    coin = null,
    page = null,
    hideSearch,
    navigate,
    storage,
}) {
    const links = menuLinks({ legacyBase, coin, network });
    const searchHidden = hideSearch ?? page === 'home';

    return (
        <header className={styles.header}>
            <div className={`${layoutStyles.container} ${styles.headerInner}`}>
                <a className={styles.brand} href={links?.nav[0].href || `/${network}`}>
                    <img src={logo} alt="XChain Explorer" className={styles.logo} />
                </a>
                <nav className={styles.navigation} aria-label="Primary navigation">
                    {(links?.nav || []).map((item) => {
                        const active = item.label.toLowerCase() === (
                            page === 'token' ? 'tokens' : page
                        );
                        return (
                            <a
                                key={item.label}
                                href={item.href}
                                aria-current={active ? 'page' : undefined}
                            >
                                {item.label}
                            </a>
                        );
                    })}
                </nav>
                <TopMenu links={links} />
                {searchHidden ? <span className={styles.searchSpace} /> : (
                    <Search network={network} navigate={navigate} />
                )}
                <NetworkSwitch network={network} navigate={navigate} storage={storage} />
                <span className={styles.language} lang="en">EN</span>
            </div>
        </header>
    );
}
