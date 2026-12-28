/*********************************************************************
 *
 * Copyright © 2025-2026 Dankest, LLC
 * Based on XChain Platform by Dankest, LLC - https://dankest.llc
 *
 * SPDX-License-Identifier: AGPL-3.0-or-later
 *
 * This file is part of XChain Platform. Licensed under the GNU Affero
 * General Public License v3.0 or later; see LICENSE.md. A commercial
 * license (without AGPL source-disclosure terms) is available -
 * contact legal@dankest.llc.
 *
 ********************************************************************/

import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { describe, expect, it } from 'vitest';

import {
    addressSheet,
    shareOfSupply,
} from '../../src/pages/address/addressSheet.js';

const info = {
    type: 'p2wpkh',
    balances: {
        confirmed: '0.00349830',
        pending: '0.00000000',
        received: '0.00349830',
    },
    estimated_value: {
        btc: '0.00349830',
        usd: null,
    },
    utxos: {
        confirmed: 13,
        pending: 0,
    },
};

const historyFirst = {
    action: 'SEND',
    block_index: '163736',
    timestamp: '1795834344',
};

const readStyle = path => readFileSync(resolve(process.cwd(), path), 'utf8');
const ruleBody = (source, selector) =>
    source.split(`${selector} {`, 2)[1]?.split('}', 1)[0] ?? '';

describe('addressSheet', () => {
    it('uses the row-line colour for every entity header T line', () => {
        const entityHeaderSource = readStyle('web/src/parts/entityHeader.module.css');
        const partsSource = readStyle('web/src/parts/parts.module.css');
        const [wideSource, narrowSource = ''] = entityHeaderSource.split(
            '@media (max-width: 720px)',
        );
        const lineValue = ruleBody(wideSource, '.sheet')
            .match(/--xc-entity-sheet-line:\s*([^;]+);/)?.[1]
            ?.replace(/\s+/g, ' ');
        const rowRule = ruleBody(partsSource, '.sheetRow').replace(/\s+/g, ' ');

        expect(lineValue).toBe(
            'color-mix(in srgb, var(--xc-border) 30%, transparent)',
        );
        expect(rowRule).toContain(
            `border-bottom: 1px solid var( --xc-entity-sheet-line, ${lineValue} );`,
        );
        expect(ruleBody(wideSource, '.sheet')).toContain(
            'border-top: 1px solid var(--xc-entity-sheet-line);',
        );
        expect(ruleBody(wideSource, '.sheet > dl + dl')).toContain(
            'border-left: 1px solid var(--xc-entity-sheet-line);',
        );
        expect(ruleBody(narrowSource, '.sheet > dl + dl')).toContain(
            'border-top: 1px solid var(--xc-entity-sheet-line);',
        );
    });

    it('builds both columns in display order', () => {
        expect(addressSheet(info, historyFirst)).toEqual({
            left: [
                { label: 'Blockchain', kind: 'chain', value: null },
                {
                    label: 'Confirmed balance',
                    kind: 'coin',
                    value: '0.00349830',
                },
                { label: 'Pending', kind: 'coin', value: '0.00000000' },
                {
                    label: 'Estimated value',
                    kind: 'coin',
                    value: '0.00349830',
                },
            ],
            right: [
                {
                    label: 'Total received',
                    kind: 'coin',
                    value: '0.00349830',
                },
                { label: 'Confirmed UTXOs', kind: 'int', value: 13 },
                { label: 'Address type', kind: 'text', value: 'P2WPKH' },
                {
                    label: 'Last activity',
                    kind: 'activity',
                    value: { block: '163736', timestamp: '1795834344' },
                },
            ],
        });
    });

    it('uses null for last activity when there is no history row', () => {
        const sheet = addressSheet(info);

        expect(sheet.right[3]).toEqual({
            label: 'Last activity',
            kind: 'activity',
            value: null,
        });
    });

    it('keeps the UTXO row when the nested object is missing', () => {
        const { utxos, ...withoutUtxos } = info;
        const sheet = addressSheet(withoutUtxos, historyFirst);

        expect(utxos).toEqual({ confirmed: 13, pending: 0 });
        expect(sheet.right[1]).toEqual({
            label: 'Confirmed UTXOs',
            kind: 'int',
            value: null,
        });
    });

    it('does not change either input', () => {
        const originalInfo = structuredClone(info);
        const originalHistory = structuredClone(historyFirst);

        addressSheet(info, historyFirst);

        expect(info).toEqual(originalInfo);
        expect(historyFirst).toEqual(originalHistory);
    });
});

describe('shareOfSupply', () => {
    it.each([
        ['7', '1000', '0.70'],
        ['0.00000016', '70000000', '<0.01'],
        ['7001', '70000000', '0.01'],
        ['1000', '1000', '100.00'],
        ['2000', '1000', '100.00'],
        ['5', '0', '0.00'],
        ['5', null, '0.00'],
        ['x', '10', '0.00'],
    ])('returns the bounded percentage for %j of %j', (amount, supply, expected) => {
        expect(shareOfSupply(amount, supply)).toBe(expected);
    });
});
