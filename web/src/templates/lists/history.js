// Copyright © 2025-2026 Dankest, LLC
// SPDX-License-Identifier: AGPL-3.0-or-later

import { History } from 'lucide-react';

export const configs = Object.freeze([
    Object.freeze({
        path: 'history',
        endpoint: 'history',
        icon: History,
        title: 'History',
        columns: Object.freeze([
            Object.freeze({
                label: 'Block',
                field: 'block_index',
                format: 'int',
                link: 'block',
                numeric: true,
            }),
            Object.freeze({ label: 'Time', field: 'timestamp', format: 'ago' }),
            Object.freeze({ label: 'Action', field: 'action' }),
            Object.freeze({
                label: 'Details',
                field: 'action_index',
                format: 'int',
                link: 'action',
                numeric: true,
            }),
        ]),
    }),
]);
