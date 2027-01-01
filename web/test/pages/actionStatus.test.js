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
import { NO_STATUS, legStatus, withStatus } from '../../src/pages/action/actionStatus.js';

const legs = (...statuses) => statuses.map((status) => ({ status }));

describe('status of an action read from its legs', () => {
    it('states the shared verdict, or counts the valid legs', () => {
        expect(legStatus({ sends: legs('valid', 'valid') })).toBe('valid');
        expect(legStatus({ sends: legs('invalid: insufficient funds') })).toBe('invalid: insufficient funds');
        expect(legStatus({ sends: legs('valid', 'invalid: x', 'valid') })).toBe('Valid for 2 of 3');
    });

    it('asks for the full action once when legs were left out', async () => {
        const short = { counts: { sends: 3 }, sends: legs('valid') };
        const read = vi.fn(async () => ({ sends: legs('valid', 'invalid: x', 'valid') }));
        expect(legStatus(short)).toBeNull();
        expect((await withStatus(short, read)).status).toBe('Valid for 2 of 3');
        expect(read).toHaveBeenCalledTimes(1);
        const failed = await withStatus(short, async () => { throw new Error('down'); });
        expect(failed.status).toBe(NO_STATUS);
    });

    it('asks nothing when the answer already says', async () => {
        const read = vi.fn();
        await withStatus({ status: 'valid' }, read);
        await withStatus({ sends: legs('valid'), counts: { sends: 1 } }, read);
        await withStatus({ action: 'MINT' }, read);
        expect(read).not.toHaveBeenCalled();
    });
});
