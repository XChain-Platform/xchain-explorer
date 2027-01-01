// Copyright © 2025-2026 Dankest, LLC
// SPDX-License-Identifier: AGPL-3.0-or-later

import { useEffect, useState } from 'react';

import { readDecimals } from './dispenser.js';
import { startRead } from './startRead.js';

/**
 * Reads how many decimals the token `tick` has, and nothing while `tick` is null.
 *
 * `decimals` is null until a usable answer is there, and `loading` tells that the first one is
 * still on its way. Without a usable answer the read runs again with every new `attempt` and after
 * every one of the `rounds` of payment reads, so never beside one, and never while the page is
 * hidden. Another token ends the read for the one before.
 */
export function useTokenDecimals(client, coin, tick, attempt, rounds) {
    const [answers, setAnswers] = useState(() => new Map());
    const decimals = answers.get(tick) ?? null;
    const needed = tick !== null && decimals === null;

    useEffect(() => {
        if (!needed || document.hidden) return undefined;
        return startRead(
            (signal) => client.read('token', { COIN: coin, QUERY: tick }, { signal }),
            (answer) => {
                const found = readDecimals(answer?.value?.info?.decimals);
                setAnswers((last) => new Map(last).set(tick, found));
            },
        );
    }, [attempt, client, coin, needed, rounds, tick]);

    return { decimals, loading: needed && !answers.has(tick) };
}
