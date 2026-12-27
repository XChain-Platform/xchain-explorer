// Copyright © 2025-2026 Dankest, LLC
// SPDX-License-Identifier: AGPL-3.0-or-later

// Names the raw action line the same way in every header that shows it.
export function decodedActionRow(value) {
    return { label: 'Decoded action', kind: 'payload', value };
}

// Splits "N recipients · total" into two short header rows; any other summary stays one row.
export function summaryRows(segments) {
    if (!segments) return [];
    const match = /^([\d,]+) recipients · $/.exec(segments[0]?.text ?? '');
    if (segments.length === 2 && match) {
        return [
            { label: 'Recipients', kind: 'text', value: match[1] },
            { label: 'Total sent', kind: 'actionDetails', value: [segments[1]] },
        ];
    }
    return [{ label: 'Details', kind: 'actionDetails', value: segments }];
}
