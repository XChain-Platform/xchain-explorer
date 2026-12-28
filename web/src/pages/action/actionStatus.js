// Copyright © 2025–2026 Dankest, LLC
// Based on XChain Platform by Dankest, LLC – https://dankest.llc
//
// SPDX-License-Identifier: AGPL-3.0-or-later
//
// This file is part of XChain Platform. Licensed under the GNU Affero
// General Public License v3.0 or later; see LICENSE.md. A commercial
// license (without AGPL source-disclosure terms) is available -
// contact legal@dankest.llc.

// Reads the verdict of an action whose answer carries it on its legs only.
const LEG_KINDS = ['sends', 'destroys', 'airdrops'];
export const NO_STATUS = 'Status unavailable';

function legKind(action) {
    return LEG_KINDS.find((kind) => Array.isArray(action?.[kind]) && action[kind].length > 0) ?? null;
}

// Sums up every leg: one shared verdict, or how many of them are valid.
export function legStatus(action) {
    const kind = legKind(action);
    if (!kind) return null;
    const legs = action[kind];
    // A shortened answer cannot speak for the legs it left out.
    if (Number(action.counts?.[kind] ?? legs.length) > legs.length) return null;
    const verdicts = legs.map((leg) => leg.status);
    if (verdicts.some((status) => !status)) return null;
    if (new Set(verdicts).size === 1) return verdicts[0];
    const valid = verdicts.filter((status) => status === 'valid').length;
    return `Valid for ${valid} of ${verdicts.length}`;
}

// Fills the status in, asking for the full action once when the answer was shortened.
export async function withStatus(action, readFull) {
    if (!action || action.status_reason || action.status) return action;
    let status = legStatus(action);
    const kind = legKind(action);
    if (!status && kind && Number(action.counts?.[kind]) > action[kind].length) {
        status = await readFull().then(legStatus, () => null) ?? NO_STATUS;
    }
    return status ? { ...action, status } : action;
}
