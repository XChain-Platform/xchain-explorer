// Copyright © 2025–2026 Dankest, LLC
// Based on XChain Platform by Dankest, LLC – https://dankest.llc
//
// SPDX-License-Identifier: AGPL-3.0-or-later
//
// This file is part of XChain Platform. Licensed under the GNU Affero
// General Public License v3.0 or later; see LICENSE.md. A commercial
// license (without AGPL source-disclosure terms) is available -
// contact legal@dankest.llc.

import { Info, Users } from 'lucide-react';
import * as Lucide from 'lucide-react';
import { int } from '../../parts/format.js';
import { LandingCard } from '../../parts/landing/LandingCard.jsx';
import { AddressActivityHero } from './AddressActivityHero.jsx';
import { BiggestHolders, NewestAddresses } from './AddressLists.jsx';
import { loadAddressStats } from './loadAddressStats.js';
import styles from './addressesLanding.module.css';

function isCounting(data, ...sections) {
    const counting = Array.isArray(data?.counting) ? data.counting : [];
    return counting.includes('address') || sections.some((section) => (
        data?.[section] === null || counting.includes(section)
    ));
}

function CountingCard({ icon, title, window }) {
    return (
        <LandingCard icon={icon} title={title} window={window}>
            <small className={styles.state}>Still counting</small>
        </LandingCard>
    );
}

function registrationCount(value) {
    return Number(value) === 0 ? 'none so far' : `${int(value)} so far`;
}

export function AddressesLandingBody({ data, error }) {
    if (error) {
        return <small className={styles.state}>Address figures are not available right now.</small>;
    }

    const heroCounting = data !== null
        && isCounting(data, 'used_total', 'first_action_time', 'active', 'chains');
    const newestCounting = data !== null && isCounting(data, 'newest');
    const registrationsCounting = data !== null && isCounting(data, 'registered_total');

    return (
        <div className={styles.body}>
            {heroCounting ? (
                <CountingCard
                    icon={Users}
                    title="Active versus total"
                    window="last 30 days against all time"
                />
            ) : <AddressActivityHero data={data} />}
            <div className={styles.lists}>
                {newestCounting ? (
                    <CountingCard
                        icon={Lucide.UserPlus}
                        title="Newest addresses"
                        window="by first action, newest first"
                    />
                ) : <NewestAddresses data={data} />}
                <BiggestHolders data={data} />
            </div>
            {data !== null ? (
                <div className={styles.note}>
                    <Info size={16} aria-hidden="true" />
                    {registrationsCounting ? (
                        <small className={styles.state}>Still counting</small>
                    ) : (
                        <span>
                            The table below lists ADDRESS registrations only (addresses that saved
                            fee or memo preferences), {registrationCount(data.registered_total)}.
                            The figures above count every address that has acted.
                        </span>
                    )}
                </div>
            ) : null}
        </div>
    );
}

function listSub({ data }) {
    if (data !== null
        && data.failed?.length === 0
        && !isCounting(data, 'registered_total')
        && typeof data.registered_total === 'number') {
        return `${data.registered_total.toLocaleString('en-US')} ADDRESS actions, newest first`;
    }
    return 'ADDRESS actions, newest first';
}

export const addressesLanding = {
    load: ({ client, network, coin, coins }) => loadAddressStats({
        network,
        coin,
        coins,
        readStats: (one) => client.read('addressStats', { COIN: one }),
        readHolders: (one) => client.read(
            'richList',
            { COIN: one, QUERY: 'XCHAIN' },
            { query: { limit: 5 } },
        ),
    }),
    Body: AddressesLandingBody,
    listTitle: 'Registered addresses',
    listSub,
};
