// Copyright © 2025–2026 Dankest, LLC
// Based on XChain Platform by Dankest, LLC – https://dankest.llc
//
// SPDX-License-Identifier: AGPL-3.0-or-later
//
// This file is part of XChain Platform. Licensed under the GNU Affero
// General Public License v3.0 or later; see LICENSE.md. A commercial
// license (without AGPL source-disclosure terms) is available -
// contact legal@dankest.llc.

import { ChainBadge } from '@xchain-wallet/core/ui/ChainBadge.jsx';
import * as Lucide from 'lucide-react';
import { PageLink } from '../../links/FieldLink.jsx';
import { ago, int, short } from '../../parts/format.js';
import { LandingCard } from '../../parts/landing/LandingCard.jsx';
import { RankedList } from '../../parts/landing/RankedList.jsx';
import { chainDescriptor } from '../../shell/SearchResults.jsx';
import styles from './contractLists.module.css';

const { Copy, Sparkles, Trophy } = Lucide;

function plural(value, singular, pluralForm = `${singular}s`) {
    return `${int(value)} ${Number(value) === 1 ? singular : pluralForm}`;
}

function contractHref(coin, contractIndex) {
    return `/${encodeURIComponent(coin)}/contract/${encodeURIComponent(contractIndex)}`;
}

function addressHref(coin, source) {
    return `/${encodeURIComponent(coin)}/address/${encodeURIComponent(source)}`;
}

function ChainBadges({ coins }) {
    return coins.map((coin) => (
        <span className={styles.chainBadge} key={coin}>
            <ChainBadge descriptor={chainDescriptor(coin)} size="sm" />
        </span>
    ));
}

function Primary({ coins, children }) {
    return (
        <span className={styles.primary}>
            {coins.length > 0 ? <ChainBadges coins={coins} /> : null}
            {children}
        </span>
    );
}

function UsageBar({ value, maximum }) {
    const numericValue = Number(value);
    const numericMaximum = Number(maximum);
    const width = numericValue > 0 && numericMaximum > 0
        ? Math.max(2, (numericValue / numericMaximum) * 100)
        : 0;

    return (
        <span className={styles.usageTrack} aria-hidden="true">
            <span className={styles.usageFill} style={{ width: `${width}%` }} />
        </span>
    );
}

function versionLabel(version) {
    const value = String(version);
    return /^v/i.test(value) ? value : `v${value}`;
}

function newestItems(view, multi) {
    return view.newest.map((row) => ({
        key: `${row.coin}:${row.contract_index}`,
        primary: (
            <Primary coins={multi ? [row.coin] : []}>
                <a href={contractHref(row.coin, row.contract_index)}>{row.name ?? 'Unnamed'}</a>
                {row.version != null && row.version !== '' ? (
                    <span className={styles.version}>{versionLabel(row.version)}</span>
                ) : null}
            </Primary>
        ),
        secondary: (
            <>
                <PageLink kind="block" value={row.block_index} coin={row.coin}>
                    block {int(row.block_index)}
                </PageLink> by{' '}
                <a className={styles.mono} href={addressHref(row.coin, row.source)}>
                    {short(row.source, 6, 6)}
                </a>
            </>
        ),
        value: ago(row.block_time),
    }));
}

function mostUsedItems(view, multi) {
    const maximum = view.most_used[0]?.calls;
    return view.most_used.map((row) => ({
        key: `${row.coin}:${row.contract_index}`,
        primary: (
            <Primary coins={multi ? [row.coin] : []}>
                <a href={contractHref(row.coin, row.contract_index)}>{row.name ?? 'Unnamed'}</a>
            </Primary>
        ),
        secondary: (
            <>
                <PageLink kind="contract" value={row.contract_index} coin={row.coin}>
                    #{int(row.contract_index)}
                </PageLink> · {plural(row.callers, 'caller')}
                {row.last_time == null ? null : <> · last call {ago(row.last_time)}</>}
            </>
        ),
        extra: <UsageBar value={row.calls} maximum={maximum} />,
        value: plural(row.calls, 'call'),
    }));
}

function recentCallsNote(recentCalls) {
    if (Number(recentCalls.contracts) === 0) {
        return 'Last 30 days: no contract was called.';
    }

    const top = recentCalls.top;
    const topName = top?.name ?? `contract #${int(top?.contract_index)}`;
    if (Number(recentCalls.contracts) === 1) {
        return `Last 30 days: only ${topName} was called (${plural(recentCalls.calls, 'call')}).`;
    }

    return `Last 30 days: ${plural(recentCalls.contracts, 'contract')} were called `
        + `(${plural(recentCalls.calls, 'call')}), most often ${topName} `
        + `(${plural(top?.calls, 'call')}).`;
}

function templateItems(view, multi) {
    const maximum = view.templates[0]?.deploys;
    return view.templates.map((row) => ({
        key: row.code_hash,
        primary: (
            <Primary coins={multi ? row.coins : []}>
                <span>{row.name ?? 'Unnamed'}</span>
            </Primary>
        ),
        secondary: (
            <>
                code {short(row.code_hash, 8, 6)}
                {row.cooldown_blocks == null
                    ? null
                    : <> · cooldown {plural(row.cooldown_blocks, 'block')}</>}
            </>
        ),
        extra: <UsageBar value={row.deploys} maximum={maximum} />,
        value: plural(row.deploys, 'deploy'),
    }));
}

function hasNoView(data) {
    return data !== null && data.view == null;
}

export function NewlyDeployedCard({ data }) {
    if (hasNoView(data)) return null;
    const view = data?.view;
    const multi = (data?.coins?.length ?? 0) > 1;

    return (
        <LandingCard icon={Sparkles} title="Newly deployed" window="latest 5, all time">
            <RankedList
                ariaLabel="Newly deployed contracts"
                items={view ? newestItems(view, multi) : []}
                emptyText="No contracts deployed yet."
                loading={data === null}
            />
        </LandingCard>
    );
}

export function MostUsedCard({ data }) {
    if (hasNoView(data)) return null;
    const view = data?.view;
    const multi = (data?.coins?.length ?? 0) > 1;

    return (
        <LandingCard
            icon={Trophy}
            title="Most used"
            window="all time"
            note={view ? recentCallsNote(view.recent_calls) : null}
        >
            <RankedList
                ariaLabel="Most called contracts"
                items={view ? mostUsedItems(view, multi) : []}
                emptyText="No contract has been called yet."
                loading={data === null}
            />
        </LandingCard>
    );
}

export function PopularTemplatesCard({ data }) {
    if (hasNoView(data)) return null;
    const view = data?.view;
    const multi = (data?.coins?.length ?? 0) > 1;

    return (
        <LandingCard icon={Copy} title="Popular templates" window="all time">
            <RankedList
                ariaLabel="Code deployed more than once"
                items={view ? templateItems(view, multi) : []}
                emptyText="No code has been deployed more than once yet."
                loading={data === null}
            />
        </LandingCard>
    );
}
