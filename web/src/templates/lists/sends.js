// Copyright © 2025-2026 Dankest, LLC
// SPDX-License-Identifier: AGPL-3.0-or-later

import { cloneElement } from 'react';
import { Send } from 'lucide-react';

import {
    addressCell,
    blockCell,
    detailsCell,
    timeCell,
} from '../../lists/cells.jsx';
import { int } from '../../parts/format.js';

function sendDetailsCell() {
    const column = detailsCell('Details');
    return {
        ...column,
        render(row, index, context) {
            const rendered = column.render(row, index, context);
            const count = row.details?.sends?.length ?? 0;
            if (count < 2) return rendered;

            return cloneElement(rendered, {
                segments: [
                    { text: 'sent ' },
                    ...rendered.props.segments.map((segment) => (
                        segment?.text === `${count} recipients`
                            ? { ...segment, text: `${int(count)} recipients` }
                            : segment
                    )),
                ],
            });
        },
    };
}

export function groupSends(rows) {
    const grouped = new Map();

    rows.forEach((row) => {
        const key = row.action_index ?? Symbol();
        const current = grouped.get(key);
        const send = {
            amount: row.amount,
            destination: row.destination,
            tick: row.tick,
        };

        if (current) {
            current.details.sends.push({ ...send, tick: current.tick });
            return;
        }

        grouped.set(key, {
            ...row,
            action: 'SEND',
            details: {
                destination: null,
                sends: [send],
                tick: null,
            },
        });
    });

    return [...grouped.values()];
}

export const configs = Object.freeze([
    Object.freeze({
        path: 'sends',
        endpoint: 'sends',
        multiChain: true,
        icon: Send,
        title: 'Sends',
        mapRows: groupSends,
        columns: Object.freeze([
            Object.freeze(blockCell('Block')),
            Object.freeze(timeCell('Time')),
            Object.freeze(addressCell('Source', 'source')),
            Object.freeze(sendDetailsCell()),
        ]),
    }),
]);
