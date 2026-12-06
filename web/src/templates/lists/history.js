// Copyright © 2025-2026 Dankest, LLC
// SPDX-License-Identifier: AGPL-3.0-or-later

import { History } from 'lucide-react';

import {
    actionCell,
    blockCell,
    detailsCell,
    timeCell,
} from '../../lists/cells.jsx';

export const configs = Object.freeze([
    Object.freeze({
        path: 'history',
        endpoint: 'history',
        icon: History,
        multiChain: true,
        title: 'History',
        columns: Object.freeze([
            Object.freeze(blockCell('Block')),
            Object.freeze(timeCell('Time')),
            Object.freeze(actionCell('Action')),
            Object.freeze(detailsCell('Details')),
        ]),
    }),
]);
