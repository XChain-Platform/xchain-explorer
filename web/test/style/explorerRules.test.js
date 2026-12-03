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
            expect(Object.keys(rule).sort(), rule.id).toEqual([
                'component',
                'example',
                'id',
                'measuredOn',
                'property',
                'token',
                'value',
                'walletRule',
            ]);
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

    it('keeps differing page values in open rulings', () => {
        const surveyedUrls = new Set(surveyData.urls);
        const ids = new Set(explorerRules.rules.map(({ id }) => id));

        expect(explorerRules.openRulings.length).toBeGreaterThan(0);
        for (const ruling of explorerRules.openRulings) {
            expect(Object.keys(ruling).sort(), ruling.id).toEqual([
                'component',
                'id',
                'property',
                'values',
            ]);
            expect(ids.has(ruling.id), ruling.id).toBe(false);
            ids.add(ruling.id);
            expect(COMPONENTS, ruling.id).toContain(ruling.component);
            expect(new Set(ruling.values.map(({ value }) => value)).size, ruling.id)
                .toBeGreaterThan(1);
            for (const entry of ruling.values) {
                expect(Object.keys(entry).sort(), ruling.id).toEqual(['url', 'value']);
                expect(surveyedUrls.has(entry.url), `${ruling.id}: ${entry.url}`).toBe(true);
                expect(
                    surveyData.measurements.some((measurement) => (
                        measurement.url === entry.url
                        && JSON.stringify(measurement.components[ruling.component] ?? [])
                            .includes(JSON.stringify(entry.value))
                    )),
                    `${ruling.id}: ${entry.value} at ${entry.url}`,
                ).toBe(true);
            }
        }
    });
});
