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
import { btcCoin } from '../../api/networks.js';
import { HeaderLine } from '../../parts/HeaderLine.jsx';
import { ApiGroups } from './ApiGroups.jsx';
import { apiGroups, endpointTotal } from './apiGroups.js';
import { ApiHero } from './ApiHero.jsx';
import { ApiReference } from './ApiReference.jsx';
import { ApiStart } from './ApiStart.jsx';
import styles from './apiPage.module.css';

const EMPTY_SPEC = Object.freeze({ paths: Object.freeze({}) });

function WiredApiPage({ network, client }) {
    const [spec, setSpec] = useState();
    const [requestedTag, setRequestedTag] = useState();

    useEffect(() => {
        let active = true;

        void fetch('/openapi.json')
            .then((response) => response.json())
            .then((openapi) => {
                if (active) setSpec(openapi);
            })
            .catch(() => {
                if (active) setSpec(EMPTY_SPEC);
            });

        return () => { active = false; };
    }, []);

    const endpointCount = spec ? endpointTotal(spec) : '...';
    const groupCount = spec ? apiGroups(spec).length : '...';
    const renderedSpec = spec || EMPTY_SPEC;

    return (
        <main className={styles.page}>
            <ApiHero endpointCount={endpointCount} groupCount={groupCount} />
            <ApiStart coin={btcCoin(network)} client={client} />
            <ApiGroups openapi={renderedSpec} onPick={setRequestedTag} />
            <ApiReference spec={renderedSpec} requestedTag={requestedTag} />
        </main>
    );
}

export function ApiPage({ network, client }) {
    if (!client) {
        return (
            <main className={styles.page}>
                <HeaderLine title="API" />
                <ApiReference />
            </main>
        );
    }

    return <WiredApiPage network={network} client={client} />;
}
