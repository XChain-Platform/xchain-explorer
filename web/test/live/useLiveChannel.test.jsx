// Copyright © 2025–2026 Dankest, LLC
// Based on XChain Platform by Dankest, LLC – https://dankest.llc
//
// SPDX-License-Identifier: AGPL-3.0-or-later
//
// This file is part of XChain Platform. Licensed under the GNU Affero
// General Public License v3.0 or later; see LICENSE.md. A commercial
// license (without AGPL source-disclosure terms) is available -
// contact legal@dankest.llc.

import { cleanup, render } from '@testing-library/react';
import { afterEach, describe, expect, it, vi } from 'vitest';

import { useLiveChannel } from '../../src/live/useLiveChannel.js';

afterEach(cleanup);

function Harness({ coin, channel, entityId, handler, feed }) {
    useLiveChannel(coin, channel, entityId, handler, feed);
    return null;
}

describe('useLiveChannel', () => {
    it('unsubscribes on argument change and unmount', () => {
        const firstOff = vi.fn();
        const secondOff = vi.fn();
        const feed = {
            subscribe: vi.fn()
                .mockReturnValueOnce(firstOff)
                .mockReturnValueOnce(secondOff),
        };
        const handler = vi.fn();
        const view = render(
            <Harness
                coin="TBTC"
                channel="address"
                entityId="1first"
                handler={handler}
                feed={feed}
            />,
        );

        expect(feed.subscribe).toHaveBeenCalledWith('TBTC', 'address', '1first', handler);
        view.rerender(
            <Harness
                coin="TBTC"
                channel="address"
                entityId="1second"
                handler={handler}
                feed={feed}
            />,
        );
        expect(firstOff).toHaveBeenCalledOnce();
        expect(feed.subscribe).toHaveBeenLastCalledWith('TBTC', 'address', '1second', handler);

        view.unmount();
        expect(secondOff).toHaveBeenCalledOnce();
    });
});
