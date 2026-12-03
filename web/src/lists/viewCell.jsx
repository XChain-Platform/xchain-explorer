// Copyright © 2025–2026 Dankest, LLC
// Based on XChain Platform by Dankest, LLC – https://dankest.llc
//
// SPDX-License-Identifier: AGPL-3.0-or-later
//
// This file is part of XChain Platform. Licensed under the GNU Affero
// General Public License v3.0 or later; see LICENSE.md. A commercial
// license (without AGPL source-disclosure terms) is available -
// contact legal@dankest.llc.

import { ChevronRight } from 'lucide-react';

import partStyles from '../parts/parts.module.css';

function present(value) {
    return value !== null && value !== undefined && value !== '';
}

export function viewCell() {
    return {
        label: 'View',
        key: 'view',
        align: 'right',
        width: '7rem',
        render(row, index, context = {}) {
            if (!present(context.coin)) return null;

            let href;
            let label;
            if (present(row.action_index)) {
                href = `/${encodeURIComponent(context.coin)}/action/${encodeURIComponent(row.action_index)}`;
                label = `View action ${row.action_index}`;
            } else if (present(row.tx_hash)) {
                href = `/${encodeURIComponent(context.coin)}/tx/${encodeURIComponent(row.tx_hash)}`;
                label = 'View transaction';
            } else {
                return null;
            }

            return (
                <a aria-label={label} className={partStyles.headerAction} href={href}>
                    View
                    <ChevronRight aria-hidden="true" size={16} />
                </a>
            );
        },
    };
}
