// Copyright © 2025–2026 Dankest, LLC
// Based on XChain Platform by Dankest, LLC – https://dankest.llc
//
// SPDX-License-Identifier: AGPL-3.0-or-later
//
// This file is part of XChain Platform. Licensed under the GNU Affero
// General Public License v3.0 or later; see LICENSE.md. A commercial
// license (without AGPL source-disclosure terms) is available -
// contact legal@dankest.llc.

import { useEffect } from 'react';

import liveFeed from './liveFeed.js';

export function useLiveChannel(coin, channel, entityId, handler, feed = liveFeed) {
    useEffect(() => {
        if (!coin || !channel || typeof handler !== 'function') return undefined;
        return feed.subscribe(coin, channel, entityId ?? null, handler);
    }, [coin, channel, entityId, handler, feed]);
}
