// Copyright © 2025–2026 Dankest, LLC
// Based on XChain Platform by Dankest, LLC – https://dankest.llc
//
// SPDX-License-Identifier: AGPL-3.0-or-later
//
// This file is part of XChain Platform. Licensed under the GNU Affero
// General Public License v3.0 or later; see LICENSE.md. A commercial
// license (without AGPL source-disclosure terms) is available -
// contact legal@dankest.llc.

import { baseOf, CHAIN_LABELS } from '../../api/networks.js';
import { amt, int } from '../../parts/format.js';

const WEIGHT_NOTES = Object.freeze({
    balance: 'Weight follows token balance.',
    flat: 'Each address counts once.',
    quadratic: 'Weight is the square root of the token balance.',
    time_weighted: 'Weight follows the average token balance over the poll.',
    stake: 'Weight follows stake.',
});

export function chainName(coin) {
    return CHAIN_LABELS[baseOf(coin)] ?? coin;
}

export function governanceSectionCounting(stats, section) {
    return stats?.[section] == null || stats?.counting?.includes(section) === true;
}

export function chainItems(coin, chains) {
    const ordered = (chains ?? []).map((chain, order) => ({ ...chain, order }));
    ordered.sort((left, right) => {
        if (left.coin === coin) return right.coin === coin ? 0 : -1;
        if (right.coin === coin) return 1;
        if (left.total == null) return right.total == null ? left.order - right.order : 1;
        if (right.total == null) return -1;
        return Number(right.total) - Number(left.total) || left.order - right.order;
    });

    return ordered.map(({ coin: chainCoin, total }) => ({
        coin: chainCoin,
        value: total == null ? 'counting' : Number(total),
        href: `/${encodeURIComponent(chainCoin)}/governance`,
    }));
}

export function proposalsUnit(total, network) {
    if (total !== 0) return null;
    if (network === 'testnet') return 'no testnet data';
    if (network === 'regtest') return 'no regtest data';
    return null;
}

export function optionLabel(latest, index) {
    return latest?.options?.[index] ?? String(index);
}

export function optionBars(latest) {
    const results = new Map((latest?.results ?? []).map((row) => [row.option_index, row]));
    const totalWeight = (latest?.options ?? []).reduce((sum, _option, index) => (
        sum + Number(results.get(index)?.total_weight ?? 0)
    ), 0);

    return (latest?.options ?? []).map((_option, index) => {
        const result = results.get(index);
        const weight = result?.total_weight ?? '0';
        const numericWeight = Number(weight);
        return {
            index,
            label: optionLabel(latest, index),
            weight,
            voters: Number(result?.voter_count ?? 0),
            percent: totalWeight === 0 ? 0 : Math.round((numericWeight / totalWeight) * 1000) / 10,
            winner: index === latest.winning_option,
        };
    });
}

export function voterText(n) {
    return Number(n) === 1 ? '1 voter' : `${n} voters`;
}

export function resultFacts(latest) {
    let voters = int(latest.total_voters);
    if (latest.min_voters != null) {
        voters += ` (minimum ${int(latest.min_voters)}, ${latest.min_voters_met ? 'met' : 'not met'})`;
    }
    const quorum = latest.quorum == null
        ? 'none'
        : `${amt(latest.quorum)}, ${latest.quorum_met ? 'met' : 'not met'}`;

    return [
        { label: 'Total weight', value: amt(latest.total_weight) },
        { label: 'Voters', value: voters },
        { label: 'Quorum', value: quorum },
        {
            label: 'Delegations on this token',
            value: latest.delegations_active == null ? 'counting' : int(latest.delegations_active),
        },
        { label: 'Closed at block', value: int(latest.close_block) },
    ];
}

function failedOutcome(reason) {
    if (reason === 'quorum') return 'Failed: quorum not met';
    if (reason === 'min_voters') return 'Failed: too few voters';
    if (reason === 'both') return 'Failed: quorum and voter minimum not met';
    return 'Failed';
}

export function outcomeText(latest) {
    let outcome;
    if (latest.poll_status === 'finalized') {
        if (latest.winning_option == null) {
            outcome = 'Finalized: no winner';
        } else {
            const bars = optionBars(latest);
            const winner = bars.find(({ winner: isWinner }) => isWinner);
            const runnerUp = bars
                .filter(({ winner: isWinner }) => !isWinner)
                .reduce((highest, bar) => (
                    Number(bar.weight) > Number(highest) ? bar.weight : highest
                ), '0');
            outcome = `Finalized: ${winner?.label ?? optionLabel(latest, latest.winning_option)} won ${amt(winner?.weight ?? 0)} to ${amt(runnerUp)}`;
        }
    } else {
        outcome = failedOutcome(latest.fail_reason);
    }
    return latest.decided_early === 1 ? `${outcome} (decided early)` : outcome;
}

function delegationsPointToWinner(latest, delegations) {
    if (delegations.length !== Number(latest.delegations_active)) return false;
    return delegations.every(({ delegate }) => {
        if (!delegate) return false;
        const ballots = (latest.timeline ?? []).filter((item) => (
            item.kind === 'ballot' && item.address === delegate
        ));
        const lastBallot = ballots.at(-1);
        return lastBallot?.choices?.includes(latest.winning_option) ?? false;
    });
}

export function resultNote(latest) {
    const weightNote = WEIGHT_NOTES[latest.weight_mode] ?? '';
    const count = Number(latest.delegations_active);
    if (!Number.isFinite(count) || count < 1) return weightNote;

    const subject = count === 1
        ? 'One vote delegation on this token'
        : `${int(count)} vote delegations on this token`;
    const delegations = (latest.timeline ?? []).filter(({ kind }) => kind === 'delegation');
    if (!delegationsPointToWinner(latest, delegations)) return `${weightNote} ${subject}.`.trim();

    const label = optionLabel(latest, latest.winning_option);
    const destination = count === 1
        ? ` points to the ${label} voter.`
        : ` point to the ${label} voters.`;
    return `${weightNote} ${subject}${destination}`.trim();
}

export function timelineRange(latest) {
    return `blocks ${int(latest.block_index)} to ${int(latest.close_block)}`;
}
