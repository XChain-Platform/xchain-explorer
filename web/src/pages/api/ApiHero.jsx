// Copyright © 2025–2026 Dankest, LLC
// Based on XChain Platform by Dankest, LLC – https://dankest.llc
//
// SPDX-License-Identifier: AGPL-3.0-or-later
//
// This file is part of XChain Platform. Licensed under the GNU Affero
// General Public License v3.0 or later; see LICENSE.md. A commercial
// license (without AGPL source-disclosure terms) is available -
// contact legal@dankest.llc.

import {
    BookOpen, FileCode, FileText, PackageOpen,
} from 'lucide-react';
import { Card } from '../../parts/Card.jsx';
import styles from './apiHero.module.css';

const LINKS = [
    {
        href: 'https://www.npmjs.com/package/@dankest-llc/xchain-sdk',
        icon: PackageOpen,
        label: 'Get the SDK',
        primary: true,
    },
    {
        href: '#what-you-can-read',
        icon: BookOpen,
        label: 'Browse endpoints',
    },
    {
        href: '/openapi.json',
        icon: FileCode,
        label: 'openapi.json',
    },
    {
        href: 'https://docs.xchain.io/llms.txt',
        icon: FileText,
        label: 'llms.txt',
    },
];

export function ApiHero({ endpointCount, groupCount }) {
    const stats = [
        [endpointCount, 'endpoints'],
        [groupCount, 'groups'],
        ['6', 'chains: BTC, LTC, DOGE and testnets'],
        ['115+', 'SDK query methods'],
    ];

    return (
        <Card className={styles.hero}>
            <div className={styles.introduction}>
                <span className={styles.eyebrow}>XCHAIN EXPLORER API</span>
                <h1 className={styles.title}>
                    The API behind the XChain SDK and the XChain wallet.
                </h1>
                <p className={styles.lead}>
                    Read tokens, balances, actions, markets, contracts and checkpoints on Bitcoin,
                    Litecoin and Dogecoin over plain HTTPS and JSON, with a WebSocket for live events.
                </p>
                <div className={styles.actions}>
                    {LINKS.map(({ href, icon: Icon, label, primary }) => (
                        <a
                            className={`${styles.action} ${primary ? styles.primaryAction : ''}`.trim()}
                            href={href}
                            key={label}
                        >
                            <Icon aria-hidden="true" size={16} />
                            {label}
                        </a>
                    ))}
                </div>
            </div>
            <dl className={styles.stats}>
                {stats.map(([value, label]) => (
                    <div className={styles.stat} key={label}>
                        <dt className={styles.statLabel}>{label}</dt>
                        <dd className={styles.statValue}>{value}</dd>
                    </div>
                ))}
            </dl>
        </Card>
    );
}
