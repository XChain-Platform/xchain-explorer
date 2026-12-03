// Copyright © 2025–2026 Dankest, LLC
// Based on XChain Platform by Dankest, LLC – https://dankest.llc
//
// SPDX-License-Identifier: AGPL-3.0-or-later
//
// This file is part of XChain Platform. Licensed under the GNU Affero
// General Public License v3.0 or later; see LICENSE.md. A commercial
// license (without AGPL source-disclosure terms) is available -
// contact legal@dankest.llc.

import { useEffect, useState } from 'react';
import {
    ArrowLeftRight,
    Code,
    Coins,
    FileCode,
    GitMerge,
    GitPullRequest,
    Globe,
    Hand,
    HelpCircle,
    Lightbulb,
    Link,
    Lock,
    Radio,
    Repeat,
    Rocket,
    Server,
    ShieldCheck,
    Store,
    Users,
} from 'lucide-react';
import { apiClient } from '../../api/client.js';
import { baseOf, btcCoin, NETWORK_COINS } from '../../api/networks.js';
import { GitHubLogo, TelegramLogo, XLogo } from '../../shell/brandIcons.jsx';
import { SOCIAL_LINKS } from '../../shell/footerLinks.js';
import { ABOUT_CONTENT, CHAIN_LAG_ALLOWANCES, releaseAge } from './aboutContent.js';
import styles from './about.module.css';

const ICONS = Object.freeze({
    ArrowLeftRight,
    Code,
    Coins,
    FileCode,
    GitMerge,
    GitPullRequest,
    Globe,
    Hand,
    HelpCircle,
    Lightbulb,
    Link,
    Lock,
    Radio,
    Repeat,
    Rocket,
    Server,
    ShieldCheck,
    Store,
    Users,
});

const SOCIAL_ICONS = Object.freeze({
    X: XLogo,
    Telegram: TelegramLogo,
    GitHub: GitHubLogo,
});

function externalProps(href) {
    return href.startsWith('http') ? { target: '_blank', rel: 'noopener' } : {};
}

function chainHealth(status, network) {
    const coins = NETWORK_COINS[network] ?? [];
    if (coins.length === 0) return null;
    const healthy = coins.filter((coin) => (
        status?.decoder_health?.[coin] === 'healthy'
        && status?.chain_lag_blocks?.[coin] <= CHAIN_LAG_ALLOWANCES[baseOf(coin)]
        && status?.decoder_lag_blocks?.[coin] <= CHAIN_LAG_ALLOWANCES[baseOf(coin)]
    )).length;
    return { healthy, total: coins.length };
}

function IconBox({ icon }) {
    const Icon = ICONS[icon];
    return (
        <span className={styles.iconBox} aria-hidden="true">
            <Icon size={18} />
        </span>
    );
}

function Tile({ item, href }) {
    const contents = (
        <>
            <IconBox icon={item.icon} />
            <span className={styles.tileCopy}>
                <strong>{item.title}</strong>
                <span>{item.description}</span>
            </span>
        </>
    );
    return href ? (
        <a className={styles.tile} href={href} {...externalProps(href)}>{contents}</a>
    ) : <div className={styles.tile}>{contents}</div>;
}

function SectionHeading({ icon, mark, markAlt, children, level: Heading = 'h2' }) {
    const Icon = icon ? ICONS[icon] : null;
    return (
        <Heading className={styles.sectionTitle}>
            {Icon ? <Icon size={22} aria-hidden="true" /> : null}
            {mark ? <img src={mark} alt={markAlt} width="22" height="22" /> : null}
            <span>{children}</span>
        </Heading>
    );
}

function FactRow({ label, children }) {
    return (
        <div className={styles.factRow}>
            <dt>{label}</dt>
            <dd>{children}</dd>
        </div>
    );
}

function Sidebar({ network, client, release }) {
    const [health, setHealth] = useState(null);
    const content = ABOUT_CONTENT.sidebar;

    useEffect(() => {
        let active = true;
        setHealth(null);
        void client.read('status', { COIN: btcCoin(network) })
            .then((status) => {
                if (active) setHealth(chainHealth(status, network));
            })
            .catch(() => {});
        return () => { active = false; };
    }, [client, network]);

    const age = release ? releaseAge(release.publishedAt) : null;
    return (
        <aside className={`${styles.card} ${styles.sidebar}`}>
            <img className={styles.logo} src={content.logo} alt={content.logoAlt} />
            <h2>{content.title}</h2>
            <dl className={styles.facts}>
                {content.facts.map((fact) => (
                    <FactRow label={fact.label} key={fact.label}>{fact.value}</FactRow>
                ))}
                {release ? (
                    <FactRow label={content.releaseLabel}>
                        <a href={release.url} {...externalProps(release.url)}>{release.tag}</a>
                        {age ? <small>{age}</small> : null}
                    </FactRow>
                ) : null}
                {release ? (
                    <FactRow label={content.codeLabel}>
                        <a
                            href={content.organizationHref}
                            {...externalProps(content.organizationHref)}
                        >
                            {release.repos} {content.repositoryLabel}
                        </a>
                    </FactRow>
                ) : null}
                {health ? (
                    <FactRow label={content.networkLabel}>
                        <span className={styles.health}>
                            <span
                                className={health.healthy === health.total
                                    ? styles.healthyDot
                                    : styles.warningDot}
                                aria-hidden="true"
                            />
                            {health.healthy === health.total
                                ? content.allChainsHealthy
                                : content.someChainsHealthy(health.healthy, health.total)}
                        </span>
                    </FactRow>
                ) : null}
            </dl>
            <div className={styles.buttons}>
                {content.buttons.map((button) => (
                    <a
                        className={button.primary ? styles.primaryButton : styles.button}
                        href={button.href}
                        key={button.label}
                        {...externalProps(button.href)}
                    >
                        {button.label}
                    </a>
                ))}
            </div>
        </aside>
    );
}

function Introduction({ coin }) {
    const content = ABOUT_CONTENT.introduction;
    return (
        <section className={styles.card}>
            <h1>{content.title}</h1>
            <p className={styles.lead}>{content.body}</p>
            <div className={styles.featureGrid}>
                {content.features.map((item) => (
                    <Tile item={item} href={`/${coin}/${item.path}`} key={item.title} />
                ))}
            </div>
        </section>
    );
}

function ProjectCard({ content }) {
    return (
        <section className={styles.card}>
            <SectionHeading
                icon={content.icon}
                mark={content.mark}
                markAlt={content.markAlt}
            >
                {content.title}
            </SectionHeading>
            <p className={styles.sectionIntro}>{content.body}</p>
            <div className={styles.itemList}>
                {content.items.map((item) => <Tile item={item} key={item.title} />)}
            </div>
        </section>
    );
}

function LinkedSection({ content, className }) {
    return (
        <section className={styles.card}>
            <SectionHeading icon={content.icon}>{content.title}</SectionHeading>
            <div className={className}>
                {content.items.map((item) => (
                    <Tile item={item} href={item.href} key={item.title} />
                ))}
            </div>
        </section>
    );
}

function Community() {
    const content = ABOUT_CONTENT.community;
    const footerSocialLabels = new Set(SOCIAL_LINKS.map(({ label }) => label));
    return (
        <section className={styles.card}>
            <SectionHeading icon={content.icon}>{content.title}</SectionHeading>
            <div className={styles.communityGrid}>
                {content.items.filter(({ socialLabel }) => (
                    footerSocialLabels.has(socialLabel)
                )).map((item) => {
                    const Icon = SOCIAL_ICONS[item.socialLabel];
                    return (
                        <a
                            className={styles.tile}
                            href={item.href}
                            key={item.title}
                            {...externalProps(item.href)}
                        >
                            <span className={styles.iconBox} aria-hidden="true"><Icon size={18} /></span>
                            <span className={styles.tileCopy}>
                                <strong>{item.title}</strong>
                                <span>{item.description}</span>
                            </span>
                        </a>
                    );
                })}
            </div>
        </section>
    );
}

export function AboutPage({ network = 'mainnet', client = apiClient }) {
    const release = typeof __XCHAIN_RELEASE__ === 'undefined' ? null : __XCHAIN_RELEASE__;
    const coin = btcCoin(network);

    return (
        <main className={styles.page}>
            <div className={styles.layout}>
                <Sidebar network={network} client={client} release={release} />
                <div className={styles.mainColumn}>
                    <Introduction coin={coin} />
                    <div className={styles.projectGrid}>
                        <ProjectCard content={ABOUT_CONTENT.project} />
                        <ProjectCard content={ABOUT_CONTENT.steward} />
                    </div>
                    <LinkedSection
                        content={ABOUT_CONTENT.involved}
                        className={styles.involvedGrid}
                    />
                    <Community />
                </div>
            </div>
        </main>
    );
}
