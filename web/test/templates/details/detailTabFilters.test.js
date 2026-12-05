// Copyright © 2025-2026 Dankest, LLC
// SPDX-License-Identifier: AGPL-3.0-or-later

import { describe, expect, it } from 'vitest';

import { apiClient } from '../../../src/api/client.js';
import endpoints from '../../../src/api/endpoints.json';
import { configs as activityConfigs } from '../../../src/templates/details/activity.js';
import { configs as contractConfigs } from '../../../src/templates/details/contract.js';
import { configs as tradingConfigs } from '../../../src/templates/details/trading.js';

const configs = [...tradingConfigs, ...contractConfigs, ...activityConfigs];

function detailParams(config) {
    return { COIN: 'TDOGE', ...config.params('3032') };
}

function tabParams(tab, params) {
    return typeof tab.params === 'function' ? tab.params(params) : { ...params, ...tab.params };
}

describe('detail tab filters', () => {
    it('resolves every tab endpoint and keeps QUERY parameters in the endpoint path', () => {
        const exceptions = [];

        for (const config of configs) {
            for (const tab of config.tabs ?? []) {
                const template = endpoints[tab.endpoint];
                expect(template, `${config.type}.${tab.key}`).toBeTypeOf('string');

                const params = tabParams(tab, detailParams(config));
                if (Object.hasOwn(params, 'QUERY') && !template.includes('{QUERY}')) {
                    exceptions.push([config.type, tab.key]);
                }
            }
        }

        expect(exceptions).toEqual([
            ['oracle', 'oracle_prices'],
            ['oracle', 'bet_feeds'],
            ['xcall', 'calls'],
            ['execution', 'executions'],
        ]);
    });

    it('builds a dispenser-specific dispense path', () => {
        const config = tradingConfigs.find(({ type }) => type === 'dispenser');
        const tab = config.tabs.find(({ key }) => key === 'dispenses');

        expect(apiClient.url(tab.endpoint, tabParams(tab, detailParams(config))))
            .toBe('/TDOGE/api/dispenses/3032/dispenser');
    });
});
