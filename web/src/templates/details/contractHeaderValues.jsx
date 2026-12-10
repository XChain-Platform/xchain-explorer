// Copyright © 2025–2026 Dankest, LLC
// Based on XChain Platform by Dankest, LLC – https://dankest.llc
//
// SPDX-License-Identifier: AGPL-3.0-or-later
//
// This file is part of XChain Platform. Licensed under the GNU Affero
// General Public License v3.0 or later; see LICENSE.md. A commercial
// license (without AGPL source-disclosure terms) is available -
// contact legal@dankest.llc.

import { AddressText } from '@xchain-wallet/core/ui/AddressText.jsx';
import { addressHref } from '../../lists/addressHref.js';
import cellStyles from '../../lists/cells.module.css';
import { Tag } from '../../parts/Tag.jsx';

const DASH = '–';

function present(value) {
    return value !== null && value !== undefined && value !== '';
}

export function contractStatusValue(status) {
    if (!present(status)) return DASH;
    const value = String(status);
    return <Tag ok={status === 'valid'}>{value.charAt(0).toUpperCase() + value.slice(1)}</Tag>;
}

export function contractDeployerValue(source, coin) {
    if (!present(source)) return DASH;
    const address = String(source);
    return (
        <a
            href={addressHref(address, coin)}
            title={address}
            style={{ display: 'block', minWidth: 0, whiteSpace: 'nowrap' }}
        >
            <AddressText address={address} className={cellStyles.linkedAddress} />
        </a>
    );
}

export function contractCodeHashValue(hash) {
    if (!present(hash)) return DASH;
    const value = String(hash);
    const text = value.length <= 24 ? value : `${value.slice(0, 12)}…${value.slice(-8)}`;
    return (
        <span
            title={value}
            style={{ fontFamily: 'var(--xc-font-mono)', whiteSpace: 'nowrap' }}
        >
            {text}
        </span>
    );
}
