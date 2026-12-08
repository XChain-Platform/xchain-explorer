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
            const returnedCount = row.details?.sends?.length ?? 0;
            const count = Number(row.legs_total) || returnedCount;
            if (count < 2) return rendered;
            return cloneElement(rendered, {
                segments: [{ text: 'sent ' }, ...rendered.props.segments.map((segment) => (
                    segment?.text === `${returnedCount} recipients`
                        ? { ...segment, text: `${int(count)} recipients` }
                        : segment
                )), ...(rendered.props.segments.some((segment) => (
                    segment?.text === `${returnedCount} recipients`
                )) ? [] : [{ text: `${int(count)} recipients` }])],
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

    for (const row of grouped.values()) {
        const count = Number(row.legs_total) || row.details.sends.length;
        if (count < 2) continue;
        if (Number(row.mixed_tokens) === 1) {
            row.details.legs_total = count;
            row.details.mixed_tokens = true;
        } else if (row.leg_total !== null && row.leg_total !== undefined && row.leg_total !== '') {
            row.details.legs_total = count;
            row.details.leg_total = row.leg_total;
            row.details.mixed_tokens = false;
            row.details.tick = row.tick;
        }
    }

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
