// Copyright © 2025–2026 Dankest, LLC
// Based on XChain Platform by Dankest, LLC – https://dankest.llc
//
// SPDX-License-Identifier: AGPL-3.0-or-later
//
// This file is part of XChain Platform. Licensed under the GNU Affero
// General Public License v3.0 or later; see LICENSE.md. A commercial
// license (without AGPL source-disclosure terms) is available -
// contact legal@dankest.llc.

import { menuLinks } from './menuLinks.js';

export const FOOTER_BLURB = 'An open source token platform for any blockchain. Live today on Bitcoin, Litecoin and Dogecoin, with no sidechains and native cross-chain swaps.';
export const FOOTER_COPYRIGHT = '© 2025–2026 Dankest, LLC.';
export const FOOTER_TRADEMARK = Object.freeze({
    text: 'XChain is a trademark of',
    owner: 'Dankest, LLC',
    href: 'https://dankest.llc',
    mark: '/images/dankest-mark.png',
});

function footerLink(label, href, external) {
    return Object.freeze({ label, href, external });
}

export const SOCIAL_LINKS = Object.freeze([
    footerLink('X', 'https://x.com/xchain_io', true),
    footerLink('Telegram', 'https://t.me/XChainPlatform', true),
    footerLink('GitHub', 'https://github.com/XChain-Platform', true),
]);

const XCHAIN_LINKS = Object.freeze([
    footerLink('Open the wallet', 'https://wallet.xchain.io', true),
    footerLink('Get started', 'https://xchain.io/get-started', true),
    footerLink('How it works', 'https://xchain.io/learn/', true),
    footerLink('Documentation', 'https://docs.xchain.io', true),
    footerLink('White paper', 'https://docs.xchain.io/whitepaper', true),
    footerLink('Run a node', 'https://xchain.io/run-a-node', true),
]);

export function footerColumns({ coin, network }) {
    const menu = menuLinks({ coin, network });
    if (menu === null) {
        return null;
    }

    const phoneLinkByLabel = new Map(menu.phoneNav.map((link) => [link.label, link]));
    const explorerLinks = Object.freeze([
        footerLink('Home', menu.home, false),
        footerLink('Tokens', phoneLinkByLabel.get('Tokens').href, false),
        footerLink('Actions', phoneLinkByLabel.get('Actions').href, false),
        footerLink('Markets', phoneLinkByLabel.get('Markets').href, false),
        footerLink('Validators', phoneLinkByLabel.get('Validators').href, false),
        footerLink(menu.api.label, menu.api.href, false),
        footerLink(menu.about.label, menu.about.href, false),
    ]);
    const legalLinks = Object.freeze([
        footerLink('Terms of Use', '/terms', false),
        footerLink('Privacy Policy', '/privacy', false),
        footerLink('Licensing', 'https://docs.xchain.io/legal/', true),
        footerLink('Trademark', 'https://docs.xchain.io/legal/trademark', true),
        footerLink('Contact', 'https://xchain.io/contact/', true),
    ]);

    return Object.freeze([
        Object.freeze({ heading: 'Explorer', links: explorerLinks }),
        Object.freeze({ heading: 'XChain', links: XCHAIN_LINKS }),
        Object.freeze({ heading: 'Legal', links: legalLinks }),
    ]);
}
