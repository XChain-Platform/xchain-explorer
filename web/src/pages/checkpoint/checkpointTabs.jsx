// Copyright (c) 2025-2026 Dankest, LLC
// Based on XChain Platform by Dankest, LLC - https://dankest.llc
//
// SPDX-License-Identifier: AGPL-3.0-or-later
//
// This file is part of XChain Platform. Licensed under the GNU Affero
// General Public License v3.0 or later; see LICENSE.md. A commercial
// license (without AGPL source-disclosure terms) is available -
// contact legal@dankest.llc.

import { FileCheck2, Layers3 } from 'lucide-react';

import { addressCell } from '../../lists/cells.jsx';
import { Tag } from '../../parts/Tag.jsx';
import { fingerprintRows, signatureRows } from './checkpointSheet.js';

const DASH = '–';
const mono = { fontFamily: 'var(--xc-font-mono)' };

const signatureColumns = [
    addressCell('Validator', 'source'),
    {
        key: 'key',
        label: 'Key',
        render: row => <span style={mono} title={row.pubkey}>{row.key}</span>,
    },
    {
        key: 'weight',
        label: 'Weight',
        render: row => row.weight ?? DASH,
    },
    {
        key: 'signed',
        label: 'Signed',
        render: row => (row.signed
            ? <Tag ok>✓ Signed</Tag>
            : <Tag>Did not sign</Tag>),
    },
];

const fingerprintColumns = [
    {
        key: 'label',
        label: 'What',
        render: row => (
            <span>
                <span style={{ display: 'block' }}>{row.label}</span>
                <span
                    style={{
                        ...mono,
                        display: 'block',
                        color: 'var(--xc-text-muted)',
                        fontSize: 'var(--xc-text-xs)',
                    }}
                >
                    {row.name}
                </span>
            </span>
        ),
    },
    {
        key: 'value',
        label: 'Value',
        render: row => (row.value === null
            ? DASH
            : <span style={mono} title={row.value}>{row.short}</span>),
    },
    {
        key: 'copy',
        label: 'Copy',
        render: row => (row.value === null ? null : (
            <button
                type="button"
                aria-label={`Copy ${row.label}`}
                onClick={() => navigator.clipboard.writeText(row.value)}
            >
                Copy
            </button>
        )),
    },
];

export const signaturesTab = {
    key: 'signatures',
    label: 'Signatures',
    icon: FileCheck2,
    columns: signatureColumns,
    localRows: (record, verify) => signatureRows(verify),
};

export const fingerprintsTab = {
    key: 'fingerprints',
    label: 'Fingerprints',
    icon: Layers3,
    columns: fingerprintColumns,
    localRows: record => fingerprintRows(record),
};
