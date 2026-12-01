/*********************************************************************
 *
 * Copyright © 2025–2026 Dankest, LLC
 * Based on XChain Platform by Dankest, LLC – https://dankest.llc
 *
 * SPDX-License-Identifier: AGPL-3.0-or-later
 *
 * This file is part of XChain Platform. Licensed under the GNU Affero
 * General Public License v3.0 or later; see LICENSE.md. A commercial
 * license (without AGPL source-disclosure terms) is available -
 * contact legal@dankest.llc.
 *
 **********************************************************************/

function actionIndex(action) {
    const value = Number(action?.action_index);
    return Number.isFinite(value) ? value : Number.POSITIVE_INFINITY;
}

function earlierAction(current, candidate) {
    if (current === null) return candidate;

    const currentExecute = current?.action === 'EXECUTE';
    const candidateExecute = candidate?.action === 'EXECUTE';
    if (currentExecute !== candidateExecute) return candidateExecute ? candidate : current;

    return actionIndex(candidate) < actionIndex(current) ? candidate : current;
}

export function primaryAction(actions) {
    if (!Array.isArray(actions) || actions.length === 0) return null;
    return actions.reduce(earlierAction, null);
}

function blockHeight(value) {
    if (value === null || value === undefined || value === '') return null;

    const height = Number(value);
    return Number.isFinite(height) ? height : null;
}

export function confirmations(tipBlock, blockIndex) {
    const tip = blockHeight(tipBlock);
    const block = blockHeight(blockIndex);
    if (tip === null || block === null || block <= 0) return 0;

    return Math.max(0, tip - block + 1);
}
