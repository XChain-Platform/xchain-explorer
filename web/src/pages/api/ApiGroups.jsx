// Copyright © 2025–2026 Dankest, LLC
// Based on XChain Platform by Dankest, LLC – https://dankest.llc
//
// SPDX-License-Identifier: AGPL-3.0-or-later
//
// This file is part of XChain Platform. Licensed under the GNU Affero
// General Public License v3.0 or later; see LICENSE.md. A commercial
// license (without AGPL source-disclosure terms) is available -
// contact legal@dankest.llc.

import * as Lucide from 'lucide-react';
import { Globe, Layers3, Radio } from 'lucide-react';
import endpoints from '../../api/endpoints.json';
import { Card } from '../../parts/Card.jsx';
import { apiGroups, endpointTotal } from './apiGroups.js';
import styles from './apiGroups.module.css';

const API_ROOT = endpoints.network.slice(0, -'network'.length);
const { Braces } = Lucide;
const CONVENTIONS = Object.freeze([
    {
        title: 'Chain in the path',
        icon: Globe,
        copy: <><code>{`${API_ROOT}...`}</code> where COIN is BTC, LTC, DOGE, TBTC, TLTC, TDOGE.</>,
    },
    {
        title: 'Lists page',
        icon: Layers3,
        copy: <>Lists answer <code>{'{total, data}'}</code>. Use page, limit (up to 100) and sortorder.</>,
    },
    {
        title: 'Errors',
        icon: Braces,
        copy: <>Errors answer <code>{'{error, code}'}</code> with a stable code.</>,
    },
    {
        title: 'Live events',
        icon: Radio,
        copy: <>WebSocket at <code>{`${API_ROOT}websocket`}</code>.</>,
    },
]);

function ConventionCard({ convention }) {
    const Icon = convention.icon;
    return (
        <Card as="article" className={styles.conventionCard}>
            <h3><Icon size={16} aria-hidden="true" />{convention.title}</h3>
            <p>{convention.copy}</p>
        </Card>
    );
}

function GroupButton({ group, onPick }) {
    const Icon = group.icon;
    return (
        <button className={styles.groupButton} type="button" onClick={() => onPick(group.name)}>
            <Card as="span" className={styles.groupCard}>
                <span className={styles.groupHeading}>
                    <span className={styles.groupIcon}><Icon size={18} aria-hidden="true" /></span>
                    <strong>{group.name}</strong>
                    <span className={styles.pill}>{group.count}</span>
                </span>
                <span className={styles.groupDescription}>{group.description}</span>
            </Card>
        </button>
    );
}

function WebSocketButton({ onPick }) {
    return (
        <button className={styles.groupButton} type="button" onClick={() => onPick('Network')}>
            <Card as="span" className={styles.groupCard}>
                <span className={styles.groupHeading}>
                    <span className={styles.groupIcon}><Radio size={18} aria-hidden="true" /></span>
                    <strong>WebSocket</strong>
                    <span className={styles.pill}>live</span>
                </span>
                <span className={styles.groupDescription}>
                    Blocks, actions, addresses, tokens, markets
                </span>
            </Card>
        </button>
    );
}

export function ApiGroups({ openapi, onPick }) {
    const groups = apiGroups(openapi);
    return (
        <div className={styles.root}>
            <div className={styles.conventions}>
                {CONVENTIONS.map((convention) => (
                    <ConventionCard convention={convention} key={convention.title} />
                ))}
            </div>
            <section className={styles.groupsSection} id="what-you-can-read">
                <div className={styles.sectionHeading}>
                    <h2>What you can read</h2>
                    <span>{endpointTotal(openapi)} endpoints in {groups.length} groups</span>
                </div>
                <div className={styles.groupGrid}>
                    {groups.map((group) => (
                        <GroupButton group={group} onPick={onPick} key={group.name} />
                    ))}
                    <WebSocketButton onPick={onPick} />
                </div>
            </section>
        </div>
    );
}
