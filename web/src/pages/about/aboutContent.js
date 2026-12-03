// Copyright © 2025–2026 Dankest, LLC
// Based on XChain Platform by Dankest, LLC – https://dankest.llc
//
// SPDX-License-Identifier: AGPL-3.0-or-later
//
// This file is part of XChain Platform. Licensed under the GNU Affero
// General Public License v3.0 or later; see LICENSE.md. A commercial
// license (without AGPL source-disclosure terms) is available -
// contact legal@dankest.llc.

export function releaseAge(publishedAt, now = Date.now()) {
    const parsed = typeof publishedAt === 'number'
        ? publishedAt * (publishedAt < 1e12 ? 1000 : 1)
        : Date.parse(publishedAt);
    if (!Number.isFinite(parsed)) return null;
    const seconds = Math.max(0, Math.floor((now - parsed) / 1000));
    if (seconds < 60) return 'just now';
    if (seconds < 3600) return `${Math.floor(seconds / 60)} min ago`;
    if (seconds < 86400) return `${Math.floor(seconds / 3600)} h ago`;
    return `${Math.floor(seconds / 86400)} days ago`;
}

export const CHAIN_LAG_ALLOWANCES = Object.freeze({
    BTC: 1,
    LTC: 4,
    DOGE: 10,
});

export const ABOUT_CONTENT = Object.freeze({
    sidebar: Object.freeze({
        logo: '/images/xchain-color-500.png',
        logoAlt: 'XChain',
        title: 'At a glance',
        facts: Object.freeze([
            Object.freeze({ label: 'Project', value: 'Open source, community driven' }),
            Object.freeze({ label: 'Chains', value: 'Bitcoin, Litecoin, Dogecoin' }),
            Object.freeze({ label: 'Sidechains', value: 'None' }),
            Object.freeze({ label: 'License', value: 'AGPL-3.0' }),
        ]),
        releaseLabel: 'Latest release',
        codeLabel: 'Code',
        repositoryLabel: 'public repositories',
        organizationHref: 'https://github.com/XChain-Platform',
        networkLabel: 'Network',
        allChainsHealthy: 'All chains in sync',
        someChainsHealthy: (healthy, total) => `${healthy} of ${total} chains in sync`,
        buttons: Object.freeze([
            Object.freeze({
                label: 'Open the wallet',
                href: 'https://wallet.xchain.io',
                primary: true,
            }),
            Object.freeze({
                label: 'View the code',
                href: 'https://github.com/XChain-Platform',
            }),
            Object.freeze({ label: 'Visit xchain.io', href: 'https://xchain.io' }),
        ]),
    }),
    introduction: Object.freeze({
        title: 'About XChain',
        body: 'XChain is an open source token platform for any blockchain. It runs today on Bitcoin, Litecoin and Dogecoin with no sidechains: one protocol carries tokens, a decentralized exchange, dispensers, smart contracts, staking, oracles, cross-chain calls and the X-Bridge.',
        features: Object.freeze([
            Object.freeze({
                icon: 'Coins',
                title: 'Tokens',
                description: 'Issue, mint and send tokens on Bitcoin, Litecoin and Dogecoin.',
                path: 'tokens',
            }),
            Object.freeze({
                icon: 'Repeat',
                title: 'Decentralized exchange',
                description: 'Trade tokens on-chain with orders and matches.',
                path: 'orders',
            }),
            Object.freeze({
                icon: 'Store',
                title: 'Dispensers',
                description: "Sell tokens automatically for the chain's coin.",
                path: 'dispensers',
            }),
            Object.freeze({
                icon: 'FileCode',
                title: 'Smart contracts',
                description: 'Deploy and call contracts across chains.',
                path: 'contracts',
            }),
            Object.freeze({
                icon: 'Lock',
                title: 'Staking',
                description: 'Stake tokens and earn validator rewards.',
                path: 'stakes',
            }),
            Object.freeze({
                icon: 'Radio',
                title: 'Oracles',
                description: 'Prices and data signed by the validator set.',
                path: 'prices',
            }),
            Object.freeze({
                icon: 'ArrowLeftRight',
                title: 'Cross-chain calls',
                description: 'One app, every supported chain, no sidechains.',
                path: 'executions',
            }),
            Object.freeze({
                icon: 'Link',
                title: 'X-Bridge',
                description: 'Move tokens between XChain chains natively.',
                path: 'bridge-transfers',
            }),
        ]),
    }),
    project: Object.freeze({
        icon: 'GitPullRequest',
        title: 'The project',
        body: 'XChain is open source, and its community decides where it goes.',
        items: Object.freeze([
            Object.freeze({
                icon: 'Code',
                title: 'Open source',
                description: 'AGPL-3.0: anyone can use, run, study and change it.',
            }),
            Object.freeze({
                icon: 'Users',
                title: 'Community driven',
                description: 'Ideas are discussed and reviewed with the community on GitHub Discussions before anyone writes the code.',
            }),
            Object.freeze({
                icon: 'Coins',
                title: 'Fees stay with XChain',
                description: 'Protocol fees go to XChain treasury addresses, kept for XChain and used as the community agrees.',
            }),
            Object.freeze({
                icon: 'Rocket',
                title: 'Anyone can build',
                description: 'Run a node, build an app or launch a token, no permission needed.',
            }),
        ]),
    }),
    steward: Object.freeze({
        mark: '/images/dankest-mark.png',
        markAlt: '',
        title: "Dankest's role: steward",
        body: 'Dankest, LLC wrote XChain and looks after it as a steward, working in the open alongside the community.',
        items: Object.freeze([
            Object.freeze({
                icon: 'ShieldCheck',
                title: 'Holds the trademark',
                description: 'So the XChain name and logo cannot be used to pass off another project.',
            }),
            Object.freeze({
                icon: 'Globe',
                title: 'Runs public services',
                description: 'This explorer, the wallet and the documentation.',
            }),
            Object.freeze({
                icon: 'GitMerge',
                title: 'Maintains the code',
                description: 'Reviews and merges contributions from the community on GitHub.',
            }),
            Object.freeze({
                icon: 'Store',
                title: 'Builds on XChain',
                description: 'Makes its own products on XChain, like games and marketplaces, the same way anyone can.',
            }),
        ]),
    }),
    involved: Object.freeze({
        icon: 'Hand',
        title: 'Get involved',
        items: Object.freeze([
            Object.freeze({
                icon: 'Lightbulb',
                title: 'Suggest a feature',
                description: 'Share it in Ideas on GitHub Discussions',
                href: 'https://github.com/orgs/XChain-Platform/discussions/categories/ideas',
            }),
            Object.freeze({
                icon: 'HelpCircle',
                title: 'Ask a question',
                description: 'Get answers in Q&A on GitHub Discussions',
                href: 'https://github.com/orgs/XChain-Platform/discussions/categories/q-a',
            }),
            Object.freeze({
                icon: 'GitPullRequest',
                title: 'Send a pull request',
                description: 'Build an idea the community agreed on',
                href: 'https://github.com/XChain-Platform',
            }),
            Object.freeze({
                icon: 'Server',
                title: 'Run a node',
                description: 'Help secure and serve the network',
                href: 'https://xchain.io/run-a-node',
            }),
        ]),
    }),
    community: Object.freeze({
        icon: 'Users',
        title: 'Join the community',
        items: Object.freeze([
            Object.freeze({
                socialLabel: 'X',
                title: 'X',
                description: '@xchain_io · News and announcements',
                href: 'https://x.com/xchain_io',
            }),
            Object.freeze({
                socialLabel: 'Telegram',
                title: 'Telegram',
                description: 'XChainPlatform · Chat with the community',
                href: 'https://t.me/XChainPlatform',
            }),
            Object.freeze({
                socialLabel: 'GitHub',
                title: 'GitHub Discussions',
                description: 'XChain-Platform · Ideas, Q&A and announcements',
                href: 'https://github.com/orgs/XChain-Platform/discussions',
            }),
        ]),
    }),
});
