// Copyright © 2025–2026 Dankest, LLC
// Based on XChain Platform by Dankest, LLC – https://dankest.llc
//
// SPDX-License-Identifier: AGPL-3.0-or-later
//
// This file is part of XChain Platform. Licensed under the GNU Affero
// General Public License v3.0 or later; see LICENSE.md. A commercial
// license (without AGPL source-disclosure terms) is available -
// contact legal@dankest.llc.

import { Children, cloneElement } from 'react';
import * as Lucide from 'lucide-react';
import {
    CircleCheck, FileCode2, List, Rocket, Users,
} from 'lucide-react';

import { CHAIN_LABELS, baseOf } from '../../api/networks.js';
import { Card } from '../../parts/Card.jsx';
import { LandingCard } from '../../parts/landing/LandingCard.jsx';
import { PageState } from '../../shell/PageState.jsx';
import { ContractFeatures } from './ContractFeatures.jsx';
import {
    MostUsedCard,
    NewlyDeployedCard,
    PopularTemplatesCard,
} from './ContractLists.jsx';
import { ContractStatBand } from './ContractStatBand.jsx';
import { loadContractStats } from './loadContractStats.js';
import styles from './contractsLanding.module.css';

const { Copy, Sparkles, Trophy } = Lucide;

const STAT_SECTIONS = Object.freeze([
    { keys: ['contracts_total'], icon: FileCode2, title: 'Contracts deployed' },
    { keys: ['valid_total', 'by_status'], icon: CircleCheck, title: 'Valid deployments' },
    { keys: ['deployers', 'code_hashes'], icon: Users, title: 'Builders' },
    { keys: ['deploys'], icon: Rocket, title: 'Deployed recently' },
]);

function isCounting(data, keys) {
    const counting = Array.isArray(data?.view?.counting) ? data.view.counting : [];
    return keys.some((key) => data?.view?.[key] == null || counting.includes(key));
}

function CountingStat({ icon: Icon, title }) {
    return (
        <Card className={styles.countingStat}>
            <div className={styles.countingLabel}>
                <Icon size={14} aria-hidden="true" />
                <span>{title}</span>
            </div>
            <p className={styles.muted}>Still counting</p>
        </Card>
    );
}

function StatBand({ data }) {
    const pending = STAT_SECTIONS.map(({ keys }) => isCounting(data, keys));
    if (!pending.some(Boolean)) return <ContractStatBand data={data} />;

    const safeData = {
        ...data,
        view: {
            ...data.view,
            contracts_total: data.view.contracts_total ?? 0,
            valid_total: data.view.valid_total ?? 0,
            by_status: data.view.by_status ?? [],
            deployers: data.view.deployers ?? 0,
            code_hashes: data.view.code_hashes ?? 0,
            deploys: data.view.deploys ?? { d7: 0, d30: 0, newest_time: null },
        },
    };
    const band = ContractStatBand({ data: safeData });
    const cards = Children.toArray(band.props.children).map((card, index) => {
        if (!pending[index]) return card;
        const { icon, title } = STAT_SECTIONS[index];
        return <CountingStat icon={icon} title={title} key={title} />;
    });
    return cloneElement(band, {}, cards);
}

function CountingList({ icon, title, window }) {
    return (
        <LandingCard icon={icon} title={title} window={window}>
            <p className={styles.muted}>Still counting</p>
        </LandingCard>
    );
}

function RankedSections({ data }) {
    return (
        <div className={styles.ranked}>
            {isCounting(data, ['newest']) ? (
                <CountingList icon={Sparkles} title="Newly deployed" window="latest 5, all time" />
            ) : <NewlyDeployedCard data={data} />}
            {isCounting(data, ['most_used', 'recent_calls']) ? (
                <CountingList icon={Trophy} title="Most used" window="all time" />
            ) : <MostUsedCard data={data} />}
            {isCounting(data, ['templates']) ? (
                <CountingList icon={Copy} title="Popular templates" window="all time" />
            ) : <PopularTemplatesCard data={data} />}
        </div>
    );
}

function Features({ data }) {
    if (!isCounting(data, ['features'])) return <ContractFeatures data={data} />;
    return (
        <LandingCard icon={List} title="Notable features" window="all time">
            <p className={styles.muted}>Still counting</p>
        </LandingCard>
    );
}

export function Body({ data, error }) {
    if (error || (data && data.view == null)) {
        return <p className={styles.muted}>Contract figures are not available right now.</p>;
    }
    if (data === null) return <PageState loading />;

    const failedNames = data.failed.map((failedCoin) => (
        CHAIN_LABELS[baseOf(failedCoin)] ?? failedCoin
    ));

    return (
        <div className={styles.body}>
            {failedNames.length > 0 ? (
                <p className={styles.muted}>Figures missing for {failedNames.join(', ')}.</p>
            ) : null}
            <StatBand data={data} />
            <RankedSections data={data} />
            <Features data={data} />
        </div>
    );
}

export function listSub({ coin, coins, data }) {
    const networkView = coins.length > 1;
    const suffix = networkView ? 'Newest first, every chain' : 'Newest first';
    const count = networkView ? data?.network_total : data?.counts?.[coin];
    if (data && data.failed.length === 0 && typeof count === 'number') {
        return `${count.toLocaleString('en-US')} contracts, ${suffix.toLowerCase()}`;
    }
    return suffix;
}

export const contractsLanding = Object.freeze({
    load: ({ client, network, coin }) => loadContractStats({
        network,
        coin,
        readStats: (one) => client.read('contractStats', { COIN: one }),
    }),
    Body,
    listTitle: 'All contracts',
    listSub,
});
