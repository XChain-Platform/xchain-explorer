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
import {
    BadgeCheck, BookOpen, ChevronUp, FileBadge, FileText, Lightbulb,
    LockKeyhole, Mail, Rocket, Scale, Server, Wallet,
} from 'lucide-react';
import { GitHubLogo, TelegramLogo, XLogo } from './brandIcons.jsx';
import styles from './footer.module.css';
import layoutStyles from './layout.module.css';
import { menuLinks } from './menuLinks.js';
import { navIcon } from './navIcons.js';

const SOCIAL_LINKS = Object.freeze([
    Object.freeze({ label: 'X', href: 'https://x.com/xchain_io', icon: XLogo }),
    Object.freeze({
        label: 'Telegram', href: 'https://t.me/XChainPlatform', icon: TelegramLogo,
    }),
    Object.freeze({
        label: 'GitHub', href: 'https://github.com/XChain-Platform', icon: GitHubLogo,
    }),
]);

const XCHAIN_LINKS = Object.freeze([
    Object.freeze({ label: 'Open the wallet', href: 'https://wallet.xchain.io', icon: Wallet }),
    Object.freeze({ label: 'Get started', href: 'https://xchain.io/get-started', icon: Rocket }),
    Object.freeze({ label: 'How it works', href: 'https://xchain.io/learn/', icon: Lightbulb }),
    Object.freeze({ label: 'Documentation', href: 'https://docs.xchain.io', icon: BookOpen }),
    Object.freeze({ label: 'White paper', href: 'https://docs.xchain.io/whitepaper', icon: FileText }),
    Object.freeze({ label: 'Run a node', href: 'https://xchain.io/run-a-node', icon: Server }),
]);

function externalLinkProps(href) {
    return href.startsWith('http') ? { target: '_blank', rel: 'noopener' } : {};
}

function FooterLink({ href, icon: Icon, label }) {
    return (
        <a href={href} {...externalLinkProps(href)}>
            <Icon aria-hidden="true" />
            <span>{label}</span>
        </a>
    );
}

function FooterColumn({ heading, links }) {
    return (
        <section className={styles.column}>
            <h2>{heading}</h2>
            <div className={styles.links}>
                {links.map((link) => <FooterLink key={link.label} {...link} />)}
            </div>
        </section>
    );
}

export function Footer({ network, coin = null, legacyBase = '' }) {
    const menu = menuLinks({ legacyBase, coin, network });
    const explorerLinks = menu
        ? [
            { label: 'Home', href: menu.home, icon: navIcon('Home') },
            ...menu.nav
                .filter(({ label }) => label !== 'Home')
                .map((link) => ({ ...link, icon: navIcon(link.label) })),
            ...[menu.api, menu.about].map((link) => ({
                ...link,
                icon: navIcon(link.label),
            })),
        ]
        : [];
    const base = legacyBase.replace(/\/$/, '');
    const legalLinks = [
        { label: 'Terms of Use', href: `${base}/terms`, icon: Scale },
        { label: 'Privacy Policy', href: `${base}/privacy`, icon: LockKeyhole },
        { label: 'Licensing', href: 'https://docs.xchain.io/legal/', icon: FileBadge },
        { label: 'Trademark', href: 'https://docs.xchain.io/legal/trademark', icon: BadgeCheck },
        { label: 'Contact', href: 'https://xchain.io/contact/', icon: Mail },
    ];

    return (
        <footer className={styles.footer}>
            <div className={`${layoutStyles.container} ${styles.container}`}>
                <div className={styles.grid}>
                    <section className={styles.brand}>
                        <img src={logo} alt="XChain Explorer" />
                        <p>
                            An open source token platform for any blockchain. Live today on Bitcoin,
                            Litecoin and Dogecoin, with no sidechains and native cross-chain swaps.
                        </p>
                        <div className={styles.socials}>
                            {SOCIAL_LINKS.map(({ label, href, icon: Icon }) => (
                                <a
                                    key={label}
                                    href={href}
                                    aria-label={label}
                                    {...externalLinkProps(href)}
                                >
                                    <Icon />
                                </a>
                            ))}
                        </div>
                    </section>
                    <FooterColumn heading="Explorer" links={explorerLinks} />
                    <FooterColumn heading="XChain" links={XCHAIN_LINKS} />
                    <FooterColumn heading="Legal" links={legalLinks} />
                </div>
                <div className={styles.bottomBar}>
                    <span>
                        © 2025–2026 Dankest, LLC. All rights reserved. XChain is a trademark of
                        Dankest, LLC.
                    </span>
                    <button
                        type="button"
                        onClick={() => window.scrollTo({ top: 0, behavior: 'smooth' })}
                    >
                        <ChevronUp aria-hidden="true" />
                        Back to top
                    </button>
                </div>
            </div>
        </footer>
    );
}
