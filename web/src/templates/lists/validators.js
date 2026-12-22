// Copyright © 2025-2026 Dankest, LLC
// SPDX-License-Identifier: AGPL-3.0-or-later

import { Fragment, createElement, useEffect, useState } from 'react';
import {
    BadgeCheck,
    CalendarCheck,
    ChartColumn,
    ChartPie,
    Coins,
    Gavel,
    GitBranch,
    ListChecks,
    Scale,
    Server,
    Shield,
    ShieldCheck,
    Users,
} from 'lucide-react';

import { checkpointRows } from '../../pages/checkpoint/nearbyCheckpoints.js';

import { apiClient } from '../../api/client.js';
import {
    actionCell,
    addressCell,
    amountCell,
    blockCell,
    numberCell,
    textCell,
    timeCell,
    tokenCell,
} from '../../lists/cells.jsx';
import { loadRewardStats } from '../../pages/rewards/loadRewardStats.js';
import { RewardsLanding as RewardStatsLanding } from '../../pages/rewards/RewardsLanding.jsx';
import {
    activeDays,
    busiestDay,
    dailyBars,
    highlightAt,
    topShare,
    typicalDay,
    typeColor,
} from '../../pages/rewards/rewardsStats.js';
import rewardStyles from '../../pages/rewards/rewardsLanding.module.css';
import { ValidatorsLanding } from '../../pages/validators/ValidatorsLanding.jsx';
import { loadValidatorsLanding } from '../../pages/validators/validatorsLanding.js';
import { StatCard } from '../../parts/StatCard.jsx';
import { BarChart } from '../../parts/landing/BarChart.jsx';
import { CalendarHeat } from '../../parts/landing/CalendarHeat.jsx';
import { DonutChart } from '../../parts/landing/DonutChart.jsx';
import { BigFigure, LandingCard } from '../../parts/landing/LandingCard.jsx';
import { int } from '../../parts/format.js';
import partStyles from '../../parts/parts.module.css';

function column(definition, field = definition.key, options = {}) {
    return Object.freeze({ ...definition, field, ...options });
}

const block = (label, field = 'block_index') => column(
    blockCell(label, field),
    field,
    { format: 'int', link: 'block', numeric: true },
);
const time = (label, field = 'timestamp') => column(
    timeCell(label, field),
    field,
    { format: 'ago' },
);
const address = (label, field) => column(addressCell(label, field), field, { link: 'address' });
const amount = (label, field) => column(
    amountCell(label, field),
    field,
    { format: 'amount', numeric: true },
);
const number = (label, field) => column(
    numberCell(label, field),
    field,
    { format: 'int', numeric: true },
);
const text = (label, field, options = {}) => column(textCell(label, field), field, options);
const token = (label, field) => column(tokenCell(label, field), field, { link: 'token' });

function millisecondsTime(label, field) {
    const definition = timeCell(label, field);
    return column({
        ...definition,
        render(row, index, context) {
            const value = row[field];
            const seconds = value === null || value === undefined || value === ''
                ? value
                : Math.floor(Number(value) / 1000);
            return definition.render({ ...row, [field]: seconds }, index, context);
        },
    }, field, { format: 'ago' });
}

function actionView(field) {
    const definition = actionCell('View', field);
    return column({
        ...definition,
        render(row, index, context = {}) {
            const value = definition.render(row, index, context);
            if (value === '–') return value;
            return createElement(
                'a',
                {
                    'aria-label': `View action ${value}`,
                    className: partStyles.viewButton,
                    href: `/${encodeURIComponent(context.coin ?? '')}/action/${encodeURIComponent(value)}`,
                },
                'View',
            );
        },
    }, field, { link: 'action' });
}

function routeCoin() {
    if (typeof window === 'undefined') return null;
    const encoded = window.location.pathname.split('/').filter(Boolean)[0];
    if (!encoded) return null;
    try {
        return decodeURIComponent(encoded).toUpperCase();
    } catch {
        return null;
    }
}

function proofSummary(response, requestedHeight) {
    const proof = response?.proof ?? response ?? {};
    const height = proof.height ?? requestedHeight;
    const capabilityCount = Object.keys(proof.capabilities ?? {}).length;
    return `Proof returned for height ${height} with ${capabilityCount} capabilities.`;
}

const REWARD_STATS_COINS = new Set(['BTC', 'TBTC', 'RBTC']);
const PHONE_QUERY = '(max-width: 767px)';
const DAY_FORMAT = new Intl.DateTimeFormat('en-US', {
    month: 'short',
    day: 'numeric',
    timeZone: 'UTC',
});

function rewardSectionPending(data, error, fields) {
    if (error || data === null || data === undefined) return true;
    const counting = Array.isArray(data.counting) ? data.counting : [];
    return fields.some((field) => data[field] == null || counting.includes(field));
}

function phoneMedia() {
    if (typeof window === 'undefined' || typeof window.matchMedia !== 'function') return null;
    return window.matchMedia(PHONE_QUERY);
}

function usePhoneLayout() {
    const [phone, setPhone] = useState(() => phoneMedia()?.matches ?? false);

    useEffect(() => {
        const media = phoneMedia();
        if (media === null) return undefined;
        const update = () => setPhone(media.matches);
        update();
        media.addEventListener?.('change', update);
        return () => media.removeEventListener?.('change', update);
    }, []);

    return phone;
}

function RewardCountingCard({ icon, title, window, tone }) {
    return createElement(
        LandingCard,
        { icon, title, window, tone },
        createElement('p', null, 'Still counting'),
    );
}

function RewardDailyCard({ data, phone }) {
    const allDays = data.daily;
    const shownDays = phone ? allDays.slice(-42) : allDays;
    const threshold = highlightAt(allDays);
    const busiest = busiestDay(allDays);
    const busiestLabel = busiest
        ? DAY_FORMAT.format(new Date(`${busiest.day}T00:00:00Z`))
        : '';
    const chart = dailyBars(shownDays, threshold);
    const note = `About ${typicalDay(allDays)} rewards on a typical day; `
        + `the busiest day was ${busiestLabel} with ${busiest?.rewards ?? 0}. `
        + `Green bars are days with ${threshold} or more.`;

    return createElement(
        LandingCard,
        {
            icon: ChartColumn,
            title: 'Rewards per day',
            window: phone ? 'last 42 full days, UTC' : 'all 100 full days, UTC',
            note,
            tone: 'hero',
        },
        createElement(
            'div',
            { className: rewardStyles.statGrid, 'aria-label': 'Reward totals' },
            createElement(StatCard, { label: 'last 24 h', value: int(data.rewards_24h) }),
            createElement(StatCard, { label: 'last 7 days', value: int(data.rewards_7d) }),
            createElement(StatCard, { label: 'all time', value: int(data.rewards) }),
        ),
        createElement(BarChart, {
            ...chart,
            height: 220,
            valueLabels: false,
            tickEvery: 14,
            legend: false,
            ariaLabel: 'Rewards per day',
            emptyText: 'No rewards in these 100 days',
        }),
    );
}

function RewardDaysCard({ data, phone }) {
    const shownDays = phone ? data.daily.slice(-56) : data.daily;
    const days = shownDays.map(({ day, rewards }) => ({ day, value: Number(rewards) || 0 }));

    return createElement(
        LandingCard,
        { icon: CalendarCheck, title: 'Days with a reward', window: 'all 100 full days, UTC' },
        createElement(BigFigure, {
            value: `${activeDays(data.daily)} of 100`,
            label: 'days had at least one reward',
        }),
        createElement(CalendarHeat, {
            days,
            cell: phone ? 24 : 32,
            ariaLabel: 'Days with a validator reward',
        }),
    );
}

function rewardSegments(byType) {
    return byType.map((entry, index) => ({
        key: entry.reward_type,
        label: entry.reward_type,
        value: entry.rewards,
        color: typeColor(entry.reward_type, index),
    }));
}

function RewardTypeRows({ byType, segments }) {
    return createElement(
        'ol',
        { className: rewardStyles.typeList, 'aria-label': 'Reward types' },
        ...byType.map((entry, index) => createElement(
            'li',
            { className: rewardStyles.typeRow, key: entry.reward_type },
            createElement('span', {
                className: rewardStyles.swatch,
                style: { backgroundColor: segments[index].color },
                'aria-hidden': true,
            }),
            createElement('code', { className: rewardStyles.typeName }, entry.reward_type),
            createElement(
                'span',
                { className: rewardStyles.typeValue },
                createElement('strong', null, int(entry.rewards)),
                createElement(
                    'span',
                    { className: rewardStyles.muted },
                    ` / ${int(entry.amount)} paid`,
                ),
            ),
        )),
    );
}

function RewardTypesCard({ data }) {
    const segments = rewardSegments(data.by_type);
    const top = topShare(data.by_type, data.rewards);
    const topRow = data.by_type.find(({ reward_type: type }) => type === top.type);
    const remaining = Number(data.rewards) - Number(topRow?.rewards ?? 0);

    return createElement(
        LandingCard,
        { icon: ChartPie, title: 'By reward type', window: 'all time' },
        createElement(
            'div',
            { className: rewardStyles.typeSummary },
            createElement(DonutChart, {
                legend: false,
                segments,
                centerValue: int(data.rewards),
                centerLabel: 'rewards',
                ariaLabel: 'Rewards by type',
            }),
            createElement(
                'div',
                { className: rewardStyles.topType },
                createElement(BigFigure, {
                    value: `${top.percent}%`,
                    label: `are ${top.type}`,
                }),
                data.by_type.length > 1 ? createElement(
                    'p',
                    { className: rewardStyles.muted },
                    `The other ${data.by_type.length - 1} types share the remaining `,
                    `${int(remaining)} rewards.`,
                ) : null,
            ),
        ),
        createElement(RewardTypeRows, { byType: data.by_type, segments }),
    );
}

function PartialRewardsLanding({ data, error }) {
    const phone = usePhoneLayout();
    const dailyPending = rewardSectionPending(
        data,
        error,
        ['rewards', 'rewards_24h', 'rewards_7d', 'daily'],
    );
    const daysPending = rewardSectionPending(data, error, ['daily']);
    const typesPending = rewardSectionPending(data, error, ['rewards', 'by_type']);

    return createElement(
        'section',
        {
            'aria-label': 'Validator reward statistics',
            className: rewardStyles.landing,
        },
        dailyPending ? createElement(RewardCountingCard, {
            icon: ChartColumn,
            title: 'Rewards per day',
            window: 'all 100 full days, UTC',
            tone: 'hero',
        }) : createElement(RewardDailyCard, { data, phone }),
        createElement(
            'div',
            { className: rewardStyles.lowerGrid },
            daysPending ? createElement(RewardCountingCard, {
                icon: CalendarCheck,
                title: 'Days with a reward',
                window: 'all 100 full days, UTC',
            }) : createElement(RewardDaysCard, { data, phone }),
            typesPending ? createElement(RewardCountingCard, {
                icon: ChartPie,
                title: 'By reward type',
                window: 'all time',
            }) : createElement(RewardTypesCard, { data }),
        ),
    );
}

function RewardsLanding(props) {
    if (!REWARD_STATS_COINS.has(props.coin)) {
        return createElement(RewardStatsLanding, props);
    }
    const pending = [
        ['rewards', 'rewards_24h', 'rewards_7d', 'daily'],
        ['daily'],
        ['rewards', 'by_type'],
    ].some((fields) => rewardSectionPending(props.data, props.error, fields));
    if (pending) {
        return createElement(PartialRewardsLanding, props);
    }
    return createElement(RewardStatsLanding, props);
}

export function ValidatorSetProof({ coin, client = apiClient }) {
    const [height, setHeight] = useState('');
    const [message, setMessage] = useState('');
    const [loading, setLoading] = useState(false);

    if (coin !== 'BTC') {
        return null;
    }

    async function requestProof(event) {
        event.preventDefault();
        const value = height.trim();
        if (!/^[0-9]+$/.test(value)) {
            setMessage('Enter a numeric BTC snapshot height.');
            return;
        }
        setLoading(true);
        setMessage('');
        try {
            const response = await client.read(
                'validatorSetProof',
                { COIN: coin },
                { query: { height: value } },
            );
            setMessage(proofSummary(response, value));
        } catch (error) {
            setMessage(error?.body?.error ?? error?.message ?? 'Proof request failed.');
        } finally {
            setLoading(false);
        }
    }

    return createElement(
        'form',
        { className: partStyles.headerActions, onSubmit: requestProof },
        createElement('input', {
            'aria-label': 'BTC snapshot block height',
            className: partStyles.headerAction,
            inputMode: 'numeric',
            onChange: (event) => setHeight(event.target.value),
            pattern: '[0-9]+',
            placeholder: 'Snapshot height',
            value: height,
        }),
        createElement(
            'button',
            { className: partStyles.headerAction, disabled: loading, type: 'submit' },
            loading ? 'Requesting...' : 'Request Proof',
        ),
        message ? createElement(
            'output',
            { className: partStyles.headerAction, role: 'status' },
            message,
        ) : null,
    );
}

function ValidatorsMark({ className }) {
    const coin = routeCoin();
    return createElement(
        Fragment,
        null,
        createElement(ShieldCheck, { 'aria-hidden': true, className }),
        coin ? createElement(ValidatorSetProof, { coin }) : null,
    );
}

const configsList = [
    {
        path: 'validators',
        endpoint: 'validators',
        icon: ValidatorsMark,
        title: 'Validators',
        landing: {
            load: loadValidatorsLanding,
            Body: ValidatorsLanding,
            listTitle: 'All validators',
            listSub: ({ data }) => (
                data && data.valid && typeof data.valid.rows === 'number'
                    ? `${data.valid.rows.toLocaleString('en-US')} valid stake rows, newest first`
                    : 'Valid stake rows, newest first'
            ),
        },
        columns: [
            block('Block'),
            time('Time'),
            address('Source', 'source'),
            text('Signing Pubkey', 'signing_pubkey', { format: 'short' }),
            text('Version', 'version'),
            amount('Stake Amount', 'amount'),
            text('Hub Address', 'hub_addr'),
            text('Chains', 'hub_chains'),
            text('Registration', 'hub_status'),
        ],
    },
    {
        path: 'validator_capabilities',
        endpoint: 'validatorCapabilities',
        icon: ListChecks,
        title: 'Validator Capabilities',
        columns: [
            time('Updated', 'updated_at'),
            text('Signing Key', 'signing_pubkey', { format: 'short' }),
            text('Capability', 'capability'),
            text('Qualified', 'qualified'),
            text('Self-Test', 'self_test_ok'),
            text('Enabled', 'enabled'),
            block('Qualified Block', 'qualified_at_block'),
        ],
    },
    {
        path: 'capability_snapshots',
        endpoint: 'capabilitySnapshots',
        icon: Users,
        title: 'Capability Snapshots',
        columns: [
            time('Time', 'created_at'),
            block('Snapshot Block', 'snapshot_block'),
            text('Capability', 'capability'),
            text('Signing Key', 'signing_pubkey', { format: 'short' }),
            amount('Stake Weight', 'amount'),
            text('Source', 'source'),
        ],
    },
    {
        path: 'checkpoints',
        endpoint: 'checkpoints',
        icon: BadgeCheck,
        title: 'State Checkpoints',
        mapRows: checkpointRows,
        columns: [
            block('Block'),
            time('Time', 'created_at'),
            number('Seq', 'checkpoint_seq'),
            block('Snapshot Block', 'snapshot_block'),
            text('State Root', 'state_root', { format: 'short' }),
            text('Block Merkle Root', 'block_merkle_root', { format: 'short' }),
            number('Signers', 'signer_count'),
            Object.freeze({
                label: 'View',
                field: 'block_index',
                format: () => 'View',
                link: 'checkpoint',
            }),
        ],
    },
    {
        path: 'reorgs',
        endpoint: 'reorgs',
        icon: GitBranch,
        title: 'Reorg History',
        columns: [
            millisecondsTime('Time', 'reorg_timestamp'),
            block('Height', 'reorg_height'),
            text('Reorg ID', 'reorg_id', { format: 'short' }),
            text('Affected Chains', 'affected_chains'),
            number('Validators', 'validator_count'),
            text('Status', 'status'),
        ],
    },
    {
        path: 'rewards',
        endpoint: 'rewards',
        icon: Coins,
        title: 'Validator Rewards',
        landing: {
            load: loadRewardStats,
            Body: RewardsLanding,
            listTitle: 'All rewards',
            listSub: ({ data }) => (
                data && typeof data.rewards === 'number' && data.rewards > 0
                    ? `${data.rewards.toLocaleString('en-US')} rewards, newest first`
                    : 'Newest first'
            ),
        },
        columns: [
            block('Block'),
            time('Time'),
            address('Source', 'source'),
            text('Signing Pubkey', 'signing_pubkey', { format: 'short' }),
            text('Reward Type', 'reward_type'),
            amount('Amount', 'amount'),
        ],
    },
    {
        path: 'full_node_verifications',
        endpoint: 'fullNodeVerifications',
        icon: Server,
        title: 'Full-Node Verifications',
        columns: [
            block('Block'),
            time('Time'),
            text('Signing Pubkey', 'signing_pubkey', { format: 'short' }),
            address('Staking Source', 'staking_source'),
            number('Epoch Height', 'epoch_height'),
            number('Target Height', 'target_height'),
            Object.freeze({
                label: 'Result',
                field: (row) => Number(row.passed) === 1 ? 'Pass' : 'Fail',
            }),
            actionView('action_index'),
        ],
    },
    {
        path: 'slash_events',
        endpoint: 'slashEvents',
        icon: Gavel,
        title: 'Slash Events',
        columns: [
            block('Block'),
            time('Time'),
            text('Slashed Pubkey', 'slashed_pubkey', { format: 'short' }),
            Object.freeze({ label: 'Contract', field: 'target_contract_index', link: 'contract' }),
            token('Token', 'tick'),
            amount('Amount', 'amount'),
            address('Destination', 'destination'),
            actionView('execution_index'),
        ],
    },
    {
        path: 'capability_slash_events',
        endpoint: 'capabilitySlashEvents',
        icon: Gavel,
        title: 'Capability Slashes',
        columns: [
            block('Block'),
            time('Time'),
            text('Slashed Pubkey', 'slashed_pubkey', { format: 'short' }),
            text('Capability', 'capability'),
            amount('Amount', 'amount'),
            address('Submitter', 'submitter'),
            actionView('slash_action_index'),
        ],
    },
    {
        path: 'slash_proposals',
        endpoint: 'slashProposals',
        icon: Scale,
        title: 'Slash Proposals',
        columns: [
            time('Time', 'created_at'),
            text('Validator', 'validator_pubkey', { format: 'short' }),
            text('Offense', 'offense_type'),
            number('Round', 'round_number'),
            text('Evidence Hash', 'evidence_hash', { format: 'short' }),
            text('Status', 'status'),
        ],
    },
    {
        path: 'attest_validator_stats',
        endpoint: 'attestValidatorStats',
        icon: Shield,
        title: 'Attestation Validator Stats',
        columns: [
            text('Validator', 'validator_pubkey', { format: 'short' }),
            text('Provider', 'provider_id'),
            number('Fulfilled', 'fulfilled_count'),
            number('Missed', 'missed_count'),
            number('Slashed', 'slashed_count'),
            amount('Quality Score', 'quality_score'),
            block('Last Block', 'last_updated_block'),
        ],
    },
];

export const configs = Object.freeze(configsList.map((config) => Object.freeze({
    ...config,
    columns: Object.freeze(config.columns),
})));
