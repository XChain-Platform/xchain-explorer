// Copyright © 2025–2026 Dankest, LLC
// Based on XChain Platform by Dankest, LLC – https://dankest.llc
//
// SPDX-License-Identifier: AGPL-3.0-or-later
//
// This file is part of XChain Platform. Licensed under the GNU Affero
// General Public License v3.0 or later; see LICENSE.md. A commercial
// license (without AGPL source-disclosure terms) is available -
// contact legal@dankest.llc.

import { cleanup, render, within } from '@testing-library/react';
import { afterEach, describe, expect, it } from 'vitest';

import { ContractFeatures } from '../../../src/pages/contracts/ContractFeatures.jsx';
import { loadContractStats } from '../../../src/pages/contracts/loadContractStats.js';
import { contractStatsBody } from '../../fixtures/contractStats.js';

const TITLES = [
    'Deployments with an unstake cooldown',
    'Deployments whose deployer can withdraw from contract custody',
    'Contract stake rows',
];

async function featureData(coin = null) {
    return loadContractStats({
        network: 'testnet',
        coin,
        readStats: (readCoin) => contractStatsBody(readCoin),
    });
}

function chips(view) {
    const card = view.getByRole('heading', { level: 3, name: 'Notable features' })
        .closest('section');
    return TITLES.map((title) => within(card).getByTitle(title));
}

afterEach(cleanup);

describe('ContractFeatures', () => {
    it('renders the chain feature chips in order with their descriptions', async () => {
        const view = render(<ContractFeatures data={await featureData('TDOGE')} />);

        expect(view.getByRole('heading', { level: 3, name: 'Notable features' })).toBeTruthy();
        expect(view.getByText('all time')).toBeTruthy();
        expect(chips(view).map((chip) => chip.textContent)).toEqual([
            'Cooldown7',
            'Owner withdraw3',
            'Stake rows4',
        ]);
        expect(chips(view).map((chip) => chip.getAttribute('title'))).toEqual(TITLES);
    });

    it('renders the merged network feature counts', async () => {
        const view = render(<ContractFeatures data={await featureData()} />);

        expect(chips(view).map((chip) => chip.textContent)).toEqual([
            'Cooldown7',
            'Owner withdraw17',
            'Stake rows6',
        ]);
    });

    it('renders nothing without a view', () => {
        const nullData = render(<ContractFeatures data={null} />);
        expect(nullData.container.childElementCount).toBe(0);
        nullData.unmount();

        const nullView = render(<ContractFeatures data={{ view: null }} />);
        expect(nullView.container.childElementCount).toBe(0);
    });
});
