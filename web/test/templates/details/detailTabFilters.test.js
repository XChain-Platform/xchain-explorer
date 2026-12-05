// Copyright © 2025-2026 Dankest, LLC
// SPDX-License-Identifier: AGPL-3.0-or-later

import { describe, expect, it } from 'vitest';

import { apiClient } from '../../../src/api/client.js';
import endpoints from '../../../src/api/endpoints.json';
import { configs as activityConfigs } from '../../../src/templates/details/activity.js';
import { configs as consensusConfigs } from '../../../src/templates/details/consensus.js';
import { configs as contractConfigs } from '../../../src/templates/details/contract.js';
import { configs as tradingConfigs } from '../../../src/templates/details/trading.js';

const configs = [
    ...tradingConfigs,
    ...contractConfigs,
    ...activityConfigs,
    ...consensusConfigs,
];

function detailParams(config) {
    return { COIN: 'TDOGE', ...config.params('3032') };
}

function tabParams(tab, params, record) {
    return typeof tab.params === 'function'
        ? tab.params(params, record)
        : { ...params, ...tab.params };
}

function tabQuery(tab, params, record) {
    return typeof tab.query === 'function' ? tab.query(params, record) : tab.query;
}

describe('detail tab filters', () => {
    it('resolves every tab endpoint and keeps QUERY parameters in the endpoint path', () => {
        const exceptions = [];

        for (const config of configs) {
            for (const tab of config.tabs ?? []) {
                const template = endpoints[tab.endpoint];
                expect(template, `${config.type}.${tab.key}`).toBeTypeOf('string');

                const params = tabParams(tab, detailParams(config), {
                    block_index: 164616,
                    data: [{ contract: 563 }],
                });
                if (Object.hasOwn(params, 'QUERY') && !template.includes('{QUERY}')) {
                    exceptions.push([config.type, tab.key]);
                }
            }
        }

        expect(exceptions).toEqual([]);
    });

    it('builds a dispenser-specific dispense path', () => {
        const config = tradingConfigs.find(({ type }) => type === 'dispenser');
        const tab = config.tabs.find(({ key }) => key === 'dispenses');

        expect(apiClient.url(tab.endpoint, tabParams(tab, detailParams(config))))
            .toBe('/TDOGE/api/dispenses/3032/dispenser');
    });

    it('builds the nearby checkpoint range path from the loaded record', () => {
        const config = consensusConfigs.find(({ type }) => type === 'checkpoint');
        const tab = config.tabs[0];
        const params = { COIN: 'TBTC', ...config.params('164616') };
        const record = { block_index: 164616 };

        expect(apiClient.url(
            tab.endpoint,
            tabParams(tab, params, record),
            tabQuery(tab, params, record),
        )).toBe('/TBTC/api/checkpoints/range?from=164591&to=164641');
    });

    it('builds the contract execution path from the loaded record', () => {
        const config = activityConfigs.find(({ type }) => type === 'execution');
        const tab = config.tabs[0];
        const params = { COIN: 'TBTC', ...config.params('566') };

        expect(apiClient.url(
            tab.endpoint,
            tabParams(tab, params, { data: [{ contract: 563 }] }),
        )).toBe('/TBTC/api/executions/563/contract');
    });
});
