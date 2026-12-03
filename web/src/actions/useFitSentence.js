// Copyright © 2025–2026 Dankest, LLC
// Based on XChain Platform by Dankest, LLC – https://dankest.llc
//
// SPDX-License-Identifier: AGPL-3.0-or-later
//
// This file is part of XChain Platform. Licensed under the GNU Affero
// General Public License v3.0 or later; see LICENSE.md. A commercial
// license (without AGPL source-disclosure terms) is available -
// contact legal@dankest.llc.

import { useCallback, useEffect, useLayoutEffect, useRef } from 'react';

const ADDRESS_SELECTOR = '[data-fit-address]';
const FALLBACK_SIDE = 6;

function middleCut(value, side) {
    return `${value.slice(0, side)}…${value.slice(-side)}`;
}

function restore(addresses, values) {
    addresses.forEach((element, index) => {
        element.textContent = values[index] ?? '';
    });
}

function fallbackCut(addresses, values) {
    addresses.forEach((element, index) => {
        const value = values[index] ?? '';
        if (value.length > FALLBACK_SIDE * 2) {
            element.textContent = middleCut(value, FALLBACK_SIDE);
        }
    });
}

export function useFitSentence(values) {
    const sentenceRef = useRef(null);

    const fit = useCallback(() => {
        const sentence = sentenceRef.current;
        if (!sentence) return;

        const addresses = [...sentence.querySelectorAll(ADDRESS_SELECTOR)];
        restore(addresses, values);
        if (sentence.scrollWidth <= sentence.clientWidth && sentence.clientWidth > 0) return;

        if (sentence.clientWidth === 0) {
            fallbackCut(addresses, values);
            return;
        }

        const sides = values.map(() => null);
        while (sentence.scrollWidth > sentence.clientWidth) {
            let longest = -1;
            let longestLength = -1;
            values.forEach((value, index) => {
                const side = sides[index];
                const length = side === null ? value.length : side * 2;
                if (value.length > 2 && length > longestLength && side !== 1) {
                    longest = index;
                    longestLength = length;
                }
            });
            if (longest === -1) return;

            const value = values[longest];
            const nextSide = sides[longest] === null
                ? Math.max(1, Math.floor((value.length - 2) / 2))
                : sides[longest] - 1;
            sides[longest] = nextSide;
            addresses[longest].textContent = middleCut(value, nextSide);
        }
    }, [values]);

    useLayoutEffect(fit, [fit]);

    useEffect(() => {
        const sentence = sentenceRef.current;
        if (!sentence) return undefined;

        const observer = typeof ResizeObserver === 'undefined'
            ? null
            : new ResizeObserver(fit);
        observer?.observe(sentence);
        window.addEventListener('resize', fit);
        return () => {
            observer?.disconnect();
            window.removeEventListener('resize', fit);
        };
    }, [fit]);

    return sentenceRef;
}
