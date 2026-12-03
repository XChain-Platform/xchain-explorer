// @vitest-environment node
// Copyright (c) 2025-2026 Dankest, LLC
// Based on XChain Platform by Dankest, LLC - https://dankest.llc
//
// SPDX-License-Identifier: AGPL-3.0-or-later

import { describe, expect, it } from 'vitest';

import explorerRules from '../../src/style-guide/explorerRules.json';
import surveyData from '../../src/style-guide/surveyData.json';

const COMPONENTS = [
    'container',
    'card',
    'panel',
    'tabBar',
    'table',
    'button',
    'badge',
    'input',
    'heading',
];

const WALLET_RULES = new Set([
    'content-width',
    'card-style',
    'framed-tabs',
    'list-rows',
    'action-buttons',
    'asset-network-badge',
    'form-standard',
    'page-header',
]);

describe('Explorer style-guide rules', () => {
    it('defines at least one measured rule for every surveyed component', () => {
        expect(Object.keys(surveyData.summary).sort()).toEqual([...COMPONENTS].sort());
        expect(new Set(explorerRules.rules.map(({ component }) => component)))
            .toEqual(new Set(COMPONENTS));

        for (const component of COMPONENTS) {
            expect(
                explorerRules.rules.filter((rule) => rule.component === component),
                component,
            ).not.toHaveLength(0);
        }
    });

    it('keeps the required rule schema and unique IDs', () => {
        const ids = new Set();

        for (const rule of explorerRules.rules) {
            const expectedKeys = [
                'component',
                'example',
                'id',
                'measuredOn',
                'property',
                'token',
                'value',
                'walletRule',
            ];
            if ('ruling' in rule) expectedKeys.push('ruling');
            expect(Object.keys(rule).sort(), rule.id).toEqual(expectedKeys.sort());
            expect(ids.has(rule.id), rule.id).toBe(false);
            ids.add(rule.id);
            expect(COMPONENTS, rule.id).toContain(rule.component);
            expect(rule.example, rule.id).toBe(rule.component);
            expect(rule.measuredOn.length, rule.id).toBeGreaterThan(0);
            expect(rule.walletRule === null || WALLET_RULES.has(rule.walletRule), rule.id)
                .toBe(true);
        }
    });

    it('uses only survey URLs where the rule component was measured', () => {
        const surveyedUrls = new Set(surveyData.urls);

        for (const rule of explorerRules.rules) {
            for (const url of rule.measuredOn) {
                expect(surveyedUrls.has(url), `${rule.id}: ${url}`).toBe(true);
                expect(
                    surveyData.measurements.some((measurement) => (
                        measurement.url === url
                        && measurement.components[rule.component]?.length > 0
                    )),
                    `${rule.id}: ${url}`,
                ).toBe(true);
            }
        }
    });

    it('records every overnight ruling with measured evidence', () => {
        expect(explorerRules.openRulings).toEqual([]);

        const ruled = explorerRules.rules.filter((rule) => 'ruling' in rule);
        expect(ruled.length).toBeGreaterThan(0);
        for (const rule of ruled) {
            expect(rule.ruling.trim(), rule.id).not.toBe('');
            expect(rule.measuredOn.length, rule.id).toBeGreaterThan(0);
        }
    });
});
