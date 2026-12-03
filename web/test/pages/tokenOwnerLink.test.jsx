// Copyright © 2025-2026 Dankest, LLC
// Based on XChain Platform by Dankest, LLC - https://dankest.llc
//
// SPDX-License-Identifier: AGPL-3.0-or-later
//
// This file is part of XChain Platform. Licensed under the GNU Affero
// General Public License v3.0 or later; see LICENSE.md. A commercial
// license (without AGPL source-disclosure terms) is available -
// contact legal@dankest.llc.

import { cleanup, render } from '@testing-library/react';
import { afterEach, describe, expect, it } from 'vitest';
import { TokenHeader } from '../../src/pages/token/TokenHeader.jsx';

const OWNER = 'tb1ql64k3uy9zgamkck5v6zwf7zantafzggse38nnl';
const token = {
    info: { coin: 'TBTC', owner: OWNER, tick: 'XCHAIN' },
};

afterEach(cleanup);

describe('TokenHeader owner link', () => {
    it('links the owner to the address page with the full address title', () => {
        const view = render(<TokenHeader token={token} network={null} />);

        const link = view.getByRole('link', { name: OWNER });
        expect(link.getAttribute('href')).toBe(`/TBTC/address/${OWNER}`);
        expect(link.getAttribute('title')).toBe(OWNER);
    });

    it('does not render an address link without an owner', () => {
        const withoutOwner = { ...token, info: { ...token.info, owner: undefined } };
        const view = render(<TokenHeader token={withoutOwner} network={null} />);

        expect(view.queryByRole('link')).toBeNull();
    });
});
