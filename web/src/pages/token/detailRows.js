/*********************************************************************
 *
 * Copyright © 2025-2026 Dankest, LLC
 * Based on XChain Platform by Dankest, LLC - https://dankest.llc
 *
 * SPDX-License-Identifier: AGPL-3.0-or-later
 *
 * This file is part of XChain Platform. Licensed under the GNU Affero
 * General Public License v3.0 or later; see LICENSE.md. A commercial
 * license (without AGPL source-disclosure terms) is available -
 * contact legal@dankest.llc.
 *
 *********************************************************************/

function valueOrNull(value) {
    return value === undefined ? null : value;
}

function lockLabel(name) {
    const words = name.replaceAll('_', ' ');
    return `${words.charAt(0).toUpperCase()}${words.slice(1)} lock`;
}

function bridgeChains(value) {
    if (Array.isArray(value)) {
        return [...value];
    }

    if (typeof value === 'string') {
        return value.split(',').map((chain) => chain.trim()).filter(Boolean);
    }

    return [];
}

export function tokenDetailRows(token) {
    const info = token?.info;
    const mints = token?.mints;
    const rows = [
        { label: 'Tick', kind: 'text', value: valueOrNull(info?.tick) },
        { label: 'Tick ID', kind: 'int', value: valueOrNull(info?.tick_id) },
        { label: 'Owner', kind: 'address', value: valueOrNull(info?.owner) },
        { label: 'Decimals', kind: 'int', value: valueOrNull(info?.decimals) },
        { label: 'Description', kind: 'text', value: valueOrNull(info?.description), multiline: true },
    ];

    for (const [name, locked] of Object.entries(token?.locks ?? {})) {
        rows.push({
            label: lockLabel(name),
            kind: 'lock',
            value: locked ? 'Locked' : 'Unlocked',
        });
    }

    rows.push(
        {
            label: 'Max mint',
            kind: 'amount',
            value: valueOrNull(mints?.max),
            decimals: valueOrNull(info?.decimals),
        },
        {
            label: 'Max mint per address',
            kind: 'amount',
            value: valueOrNull(mints?.address_max),
            decimals: valueOrNull(info?.decimals),
        },
        { label: 'Mint start block', kind: 'int', value: valueOrNull(mints?.start_block) },
        { label: 'Mint stop block', kind: 'int', value: valueOrNull(mints?.stop_block) },
        { label: 'Bridged', kind: 'int', value: valueOrNull(info?.bridged) },
        { label: 'Bridge chains', kind: 'list', value: bridgeChains(info?.bridge_chains) },
    );

    return rows;
}
