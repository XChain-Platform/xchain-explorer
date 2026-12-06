// Copyright © 2025-2026 Dankest, LLC
// SPDX-License-Identifier: AGPL-3.0-or-later

import { cleanup, render, screen, within } from '@testing-library/react';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { List } from 'lucide-react';

import {
    DetailHeader,
    DetailPage,
} from '../../src/templates/DetailPage.jsx';
import styles from '../../src/templates/detailPage.module.css';
import {
    DETAIL_CONFIGS,
    detailConfig,
    detailConfigs,
} from '../../src/templates/detailRegistry.js';

afterEach(cleanup);

const productionDetailModules = import.meta.glob('../../src/templates/details/*.js', {
    eager: true,
});

const moduleWithConfig = {
    configs: [{
        type: 'thing',
        endpoint: 'thing',
        params: (query) => ({ QUERY: query }),
        header: (data) => ({
            art: <span data-testid="thing-art">T</span>,
            title: data.title,
            sub: 'Thing detail',
            left: [{ label: 'Left field', value: data.left }],
            right: [{ label: 'Right field', value: data.right }],
        }),
        tabs: [{
            key: 'records',
            label: 'Records',
            icon: List,
            endpoint: 'thingRows',
            columns: [{ label: 'Value', key: 'value', render: (row) => row.value }],
        }],
    }],
};

describe('detail registry', () => {
    it('eagerly flattens named config arrays from injected modules', () => {
        const configs = detailConfigs({ './details/test.js': moduleWithConfig });

        expect(configs).toEqual(moduleWithConfig.configs);
        expect(detailConfig('thing', configs)).toBe(moduleWithConfig.configs[0]);
        expect(detailConfig('missing', configs)).toBeNull();
    });

    it('contains only configs exported by production detail modules', () => {
        const productionTypes = new Set(Object.values(productionDetailModules).flatMap(
            (module) => module.configs?.map(({ type }) => type) ?? [],
        ));
        const registryTypes = DETAIL_CONFIGS.map(({ type }) => type);

        registryTypes.forEach((type) => {
            expect(productionTypes.has(type), type).toBe(true);
        });
        expect(registryTypes).toContain('block');
    });
});

describe('DetailPage', () => {
    it('applies the shared detail page spacing class to the main element', () => {
        const client = { read: vi.fn(() => new Promise(() => {})) };

        render(
            <DetailPage
                coin="TBTC"
                type="thing"
                query="abc"
                client={client}
                pageConfig={moduleWithConfig.configs[0]}
            />,
        );

        expect(screen.getByRole('main').classList.contains(styles.main)).toBe(true);
    });

    it('loads the header and renders the shared entity header and tab list', async () => {
        const pageConfig = moduleWithConfig.configs[0];
        const client = {
            read: vi.fn((endpoint) => Promise.resolve(endpoint === 'thing'
                ? { title: 'Fixture thing', left: 'Left value', right: 'Right value' }
                : { total: 1, data: [{ value: 'Tab row' }] })),
        };

        render(
            <DetailPage
                coin="TBTC"
                type="thing"
                query="abc"
                client={client}
                pageConfig={pageConfig}
            />,
        );

        expect(await screen.findByRole('heading', { name: 'Fixture thing' })).toBeTruthy();
        expect(screen.getByText('Thing detail')).toBeTruthy();
        expect(screen.getByTestId('thing-art')).toBeTruthy();
        expect(screen.getByText('Left value')).toBeTruthy();
        expect(screen.getByText('Right value')).toBeTruthy();
        expect(screen.getByRole('tab', { name: 'Records' })).toBeTruthy();
        expect(await screen.findByRole('cell', { name: 'Tab row' })).toBeTruthy();
        expect(client.read).toHaveBeenCalledWith('thing', { COIN: 'TBTC', QUERY: 'abc' });
        expect(client.read).toHaveBeenCalledWith(
            'thingRows',
            { COIN: 'TBTC', QUERY: 'abc' },
            { query: { limit: 10 } },
        );
    });

    it('renders an icon header model with both row groups', () => {
        render(
            <DetailHeader model={{
                icon: List,
                title: 'Icon detail',
                sub: 'Sub line',
                left: [{ label: 'Left', value: 'A' }],
                right: [{ label: 'Right', value: 'B' }],
            }} />,
        );

        const header = screen.getByRole('heading', { name: 'Icon detail' }).closest('section');
        expect(within(header).getByRole('img', { name: 'Icon detail illustration' })).toBeTruthy();
        expect(within(header).getByText('A')).toBeTruthy();
        expect(within(header).getByText('B')).toBeTruthy();
    });
});
