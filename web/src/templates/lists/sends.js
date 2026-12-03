// Copyright © 2025-2026 Dankest, LLC
// SPDX-License-Identifier: AGPL-3.0-or-later

import { Send } from 'lucide-react';

export const configs = Object.freeze([
    Object.freeze({
        path: 'sends',
        endpoint: 'sends',
        icon: Send,
        title: 'Sends',
        columns: Object.freeze([
            Object.freeze({
                label: 'Block',
                field: 'block_index',
                format: 'int',
                link: 'block',
                numeric: true,
            }),
            Object.freeze({ label: 'Time', field: 'timestamp', format: 'ago' }),
            Object.freeze({ label: 'Source', field: 'source', link: 'address' }),
            Object.freeze({ label: 'Token', field: 'tick', link: 'token' }),
            Object.freeze({ label: 'Amount', field: 'amount', format: 'amt', numeric: true }),
            Object.freeze({ label: 'Destination', field: 'destination', link: 'address' }),
        ]),
    }),
]);
