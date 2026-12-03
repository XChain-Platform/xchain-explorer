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
    BadgeCheck, BookOpen, FileBadge, FileText, Lightbulb,
    LockKeyhole, Mail, Rocket, Scale, Server, Wallet,
} from 'lucide-react';
import { GitHubLogo, TelegramLogo, XLogo } from './brandIcons.jsx';
import styles from './footer.module.css';
import {
    FOOTER_BLURB, FOOTER_COPYRIGHT, FOOTER_TRADEMARK, footerColumns, SOCIAL_LINKS,
} from './footerLinks.js';
import layoutStyles from './layout.module.css';
import { navIcon } from './navIcons.js';

const LINK_ICONS = Object.freeze({
    'Open the wallet': Wallet,
    'Get started': Rocket,
    'How it works': Lightbulb,
    Documentation: BookOpen,
    'White paper': FileText,
    'Run a node': Server,
    'Terms of Use': Scale,
    'Privacy Policy': LockKeyhole,
    Licensing: FileBadge,
    Trademark: BadgeCheck,
    Contact: Mail,
});

const SOCIAL_ICONS = Object.freeze({
    X: XLogo,
    Telegram: TelegramLogo,
    GitHub: GitHubLogo,
});

function externalLinkProps(href) {
    return href.startsWith('http') ? { target: '_blank', rel: 'noopener' } : {};
}

function FooterLink({ href, label }) {
    const Icon = navIcon(label) ?? LINK_ICONS[label];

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

export function Footer({ network, coin = null }) {
    const columns = footerColumns({ coin, network }) ?? [];

    return (
        <footer className={styles.footer}>
            <div className={`${layoutStyles.container} ${styles.container}`}>
                <div className={styles.grid}>
                    <section className={styles.brand}>
                        <img src={logo} alt="XChain Explorer" />
                        <p>{FOOTER_BLURB}</p>
                        <div className={styles.socials}>
                            {SOCIAL_LINKS.map(({ label, href }) => {
                                const Icon = SOCIAL_ICONS[label];

                                return (
                                    <a
                                        key={label}
                                        href={href}
                                        aria-label={label}
                                        {...externalLinkProps(href)}
                                    >
                                        <Icon />
                                    </a>
                                );
                            })}
                        </div>
                    </section>
                    {columns.map((column) => (
                        <FooterColumn key={column.heading} {...column} />
                    ))}
                </div>
                <div className={styles.bottomBar}>
                    <a
                        href={FOOTER_TRADEMARK.href}
                        {...externalLinkProps(FOOTER_TRADEMARK.href)}
                    >
                        <span>{FOOTER_TRADEMARK.text} </span>
                        <img
                            src={FOOTER_TRADEMARK.mark}
                            alt=""
                            width="18"
                            height="18"
                        />
                        <strong>{FOOTER_TRADEMARK.owner}</strong>
                    </a>
                    <span>{FOOTER_COPYRIGHT}</span>
                </div>
            </div>
        </footer>
    );
}
