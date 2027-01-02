// Copyright (c) 2025-2026 Dankest, LLC
// Based on XChain Platform by Dankest, LLC - https://dankest.llc
//
// SPDX-License-Identifier: AGPL-3.0-or-later
//
// This file is part of XChain Platform. Licensed under the GNU Affero
// General Public License v3.0 or later; see LICENSE.md. A commercial
// license (without AGPL source-disclosure terms) is available -
// contact legal@dankest.llc.

import { isMined } from '../../links/fieldLinks.js';

const CONTRACT_ACTIONS = new Set([
    'DESTROY',
    'STAKE',
    'UNSTAKE',
    'DELEGATE',
    'COLLECT',
    'SLASH',
    'DEPLOY',
    'EXECUTE',
    'DEPOSIT',
    'WITHDRAW',
    'VOTE',
]);

function isNull(value) {
    return value === null || value === undefined || value === '';
}

function formatAmount(amount) {
    if (isNull(amount)) return '';
    const parts = String(amount).split('.');
    if (parts[0].length >= 4) {
        parts[0] = parts[0].replace(/(\d)(?=(\d{3})+$)/g, '$1,');
    }
    return parts.join('.');
}

function text(value) {
    return { text: String(value) };
}

function contract(value) {
    return { contract: value };
}

function actionIndex(value) {
    return { action_index: value };
}

function tokenAmount(amount, tick) {
    return { amount, tick };
}

function destroySegments(info) {
    if (Number(info.leg_count) > 1 && (info.mixed_tokens === true || !isNull(info.leg_total))) {
        if (info.mixed_tokens === true) return [text('Multiple tokens across ')];
        return [tokenAmount(info.leg_total, info.tick), text(' across ')];
    }
    return [tokenAmount(info.amount, info.tick)];
}

function stakeSegments(info) {
    const segments = [text(formatAmount(info.amount))];
    if (isNull(info.target_contract_index)) {
        segments.push(text(' capability stake'));
    } else {
        segments.push(text(' on contract '), contract(info.target_contract_index));
    }
    return segments;
}

function unstakeSegments(info, coin) {
    const segments = [text(formatAmount(info.amount))];
    if (isNull(info.target_contract_index)) {
        segments.push(text(' capability unstake'));
    } else {
        segments.push(text(' from contract '), contract(info.target_contract_index));
    }
    if (!isNull(info.cooldown_end_block)) {
        if (isMined(info.cooldown_end_block, info, coin)) {
            segments.push(text(', cooldown until block '), { block: info.cooldown_end_block });
        } else {
            segments.push(text(', cooldown until block ' + formatAmount(info.cooldown_end_block)));
        }
    }
    return segments;
}

function delegateSegments(info) {
    const format = Number(info.action_format);
    if (format === 2) return [text('Revoke capability signing key')];
    if (format === 3) {
        return [text('Revoke delegation on contract '), contract(info.target_contract_index)];
    }
    if (isNull(info.target_contract_index)) return [text('Capability delegation')];
    return [text('Delegate to contract '), contract(info.target_contract_index)];
}

function deploySegments(info) {
    if (Number(info.action_format) === 4) {
        const index = isNull(info.chunk_index) ? '?' : Number(info.chunk_index) + 1;
        const total = isNull(info.total_chunks) ? '?' : info.total_chunks;
        return [text('Contract code chunk ' + index + ' of ' + total)];
    }
    const segments = [text('Contract '), actionIndex(info.action_index)];
    if (!isNull(info.cooldown_blocks)) segments.push(text(' (stakeable)'));
    return segments;
}

function executeSegments(info) {
    return [
        text('Call ' + String(info.method_name || '') + ' on contract '),
        contract(info.contract_index),
    ];
}

function contractBalanceSegments(action, info) {
    return [
        tokenAmount(info.amount, info.tick),
        text(action === 'DEPOSIT' ? ' into contract ' : ' out of contract '),
        contract(info.contract_index),
    ];
}

/**
 * @typedef {{text: string} | {amount: unknown, tick: unknown} |
 *     {address: unknown} | {tx: unknown} | {action_index: unknown} |
 *     {contract: unknown} | {block: unknown} | {badge: unknown}} ActionDetailSegment
 */

/**
 * Describe an action from the staking and contract action group.
 *
 * @param {string} action
 * @param {Record<string, unknown>} info
 * @param {string} coin
 * @returns {ActionDetailSegment[] | null}
 */
export function describeContract(action, info, coin) {
    if (!CONTRACT_ACTIONS.has(action)) return null;

    if (action === 'DESTROY') return destroySegments(info);
    if (action === 'STAKE') return stakeSegments(info);
    if (action === 'UNSTAKE') return unstakeSegments(info, coin);
    if (action === 'DELEGATE') return delegateSegments(info);
    if (action === 'COLLECT') {
        return [text('Claim ' + formatAmount(info.amount) + ' validator reward')];
    }
    if (action === 'SLASH') {
        const capability = isNull(info.capability) ? '' : ' (' + String(info.capability) + ')';
        return [text('Slash ' + formatAmount(info.amount) + capability)];
    }
    if (action === 'DEPLOY') return deploySegments(info);
    if (action === 'EXECUTE') return executeSegments(info);
    if (action === 'DEPOSIT' || action === 'WITHDRAW') {
        return contractBalanceSegments(action, info);
    }
    return [text('Vote' + (isNull(info.vote_kind) ? '' : ': ' + String(info.vote_kind)))];
}
