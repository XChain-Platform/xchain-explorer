// Copyright © 2025-2026 Dankest, LLC
// SPDX-License-Identifier: AGPL-3.0-or-later

import { dispenserRows } from '../../dispenser/dispenser.js';

/** Gives every row of a list the same `state` as the answer about one dispenser. */
export function machineRows(body) {
    return dispenserRows(body).map((machine) => {
        if (machine?.state) return machine;
        return {
            ...machine,
            state: {
                status: machine?.current_status ?? machine?.status,
                give_remaining: machine?.escrow_remaining ?? null,
            },
        };
    });
}
