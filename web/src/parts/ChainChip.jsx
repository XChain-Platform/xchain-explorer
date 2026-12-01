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
import styles from './parts.module.css';

export function ChainChip({ descriptor, label = null, size = 'sm', className = '' }) {
    const shownDescriptor = label === null
        ? descriptor
        : { ...descriptor, displayName: label };
    return (
        <span className={`${styles.chainChip} ${className}`.trim()}>
            <ChainBadge descriptor={shownDescriptor} size={size} showName />
        </span>
    );
}
