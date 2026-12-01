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

export function primaryAction(actions) {
    if (!Array.isArray(actions) || actions.length === 0) return null;

    const executeActions = actions.filter(({ action }) => action === 'EXECUTE');
    const candidates = executeActions.length > 0 ? executeActions : actions;

    return candidates.reduce((lowest, candidate) => (
        Number(candidate.action_index) < Number(lowest.action_index)
            ? candidate
            : lowest
    ));
}

export function confirmations(tipBlock, blockIndex) {
    if (tipBlock === null || tipBlock === '' || blockIndex === null || blockIndex === '') {
        return 0;
    }

    const tip = Number(tipBlock);
    const block = Number(blockIndex);

    if (!Number.isFinite(tip) || !Number.isFinite(block)) return 0;

    return Math.max(0, tip - block + 1);
}
