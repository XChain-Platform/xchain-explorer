// Copyright © 2025–2026 Dankest, LLC
// Based on XChain Platform by Dankest, LLC – https://dankest.llc
//
// SPDX-License-Identifier: AGPL-3.0-or-later
//
// This file is part of XChain Platform. Licensed under the GNU Affero
// General Public License v3.0 or later; see LICENSE.md. A commercial
// license (without AGPL source-disclosure terms) is available -
// contact legal@dankest.llc.

import { describe, expect, it, vi } from 'vitest';

import { loadRewardStats } from '../../../src/pages/rewards/loadRewardStats.js';

describe('loadRewardStats', () => {
    it('reads reward statistics once for a supported Bitcoin chain', async () => {
        const body = { rewards: 190 };
        const client = { read: vi.fn().mockResolvedValue(body) };

        await expect(loadRewardStats({ client, coin: 'TBTC' })).resolves.toBe(body);
        expect(client.read).toHaveBeenCalledOnce();
        expect(client.read).toHaveBeenCalledWith('rewardStats', { COIN: 'TBTC' });
    });

    it.each(['TLTC', undefined])('returns null without a read for %s', async (coin) => {
        const client = { read: vi.fn() };

        await expect(loadRewardStats({ client, coin })).resolves.toBeNull();
        expect(client.read).not.toHaveBeenCalled();
    });
});
