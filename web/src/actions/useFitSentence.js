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
const SENTENCE_SELECTOR = '[data-fit-sentence]';
const FALLBACK_SIDE = 6;

function ownCell(sentence) {
    return sentence;
}

function middleCut(value, side) {
    return `${value.slice(0, side)}…${value.slice(-side)}`;
}

function fullValue(element) {
    return element.getAttribute('aria-label') ?? '';
}

function restore(addresses) {
    addresses.forEach((element) => {
        element.textContent = fullValue(element);
    });
}

function fallbackCut(addresses) {
    addresses.forEach((element) => {
        const value = fullValue(element);
        if (value.length > FALLBACK_SIDE * 2) {
            element.textContent = middleCut(value, FALLBACK_SIDE);
        }
    });
}

export function useFitSentence({ disabled = false, getCell = ownCell } = {}) {
    const sentenceRef = useRef(null);

    const fit = useCallback(() => {
        if (disabled) return;
        const sentence = sentenceRef.current;
        if (!sentence) return;

        const cell = getCell(sentence) ?? sentence;
        const measure = sentence.matches(SENTENCE_SELECTOR)
            ? sentence
            : sentence.querySelector(SENTENCE_SELECTOR) ?? sentence;
        const addresses = [...sentence.querySelectorAll(ADDRESS_SELECTOR)];
        const values = addresses.map(fullValue);
        restore(addresses);
        if (measure.scrollWidth <= cell.clientWidth && cell.clientWidth > 0) return;
        if (cell.clientWidth === 0) {
            fallbackCut(addresses);
            return;
        }

        const sides = values.map(() => null);
        while (measure.scrollWidth > cell.clientWidth) {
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
    }, [disabled, getCell]);

    useLayoutEffect(fit, [fit]);

    useEffect(() => {
        const sentence = sentenceRef.current;
        if (!sentence || disabled) return undefined;

        const cell = getCell(sentence) ?? sentence;
        const observer = typeof ResizeObserver === 'undefined'
            ? null
            : new ResizeObserver(fit);
        observer?.observe(cell);
        window.addEventListener('resize', fit);
        return () => {
            observer?.disconnect();
            window.removeEventListener('resize', fit);
        };
    }, [disabled, fit, getCell]);

    return sentenceRef;
}
