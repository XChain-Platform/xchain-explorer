// Copyright © 2025-2026 Dankest, LLC
// SPDX-License-Identifier: AGPL-3.0-or-later

import { expect } from 'vitest';

import { codeOf, drawnCode } from './drawnCode.js';

const payment = () => document.querySelector('[aria-label="Payment"]');
const code = () => document.querySelector('svg[role="img"]');
const before = (left, right) => Boolean(left.compareDocumentPosition(right) & Node.DOCUMENT_POSITION_FOLLOWING);

/** Finds the one sentence that says what the page cannot promise for a payment. */
export const unsureNote = () => document.querySelector('[aria-live="polite"] > div');

/**
 * Expects nothing to pay to. The page of an address still names it whole above, in every state,
 * and the page of one dispenser does not name it at all.
 */
export function expectOnlyNamed(address) {
    expect(payment()?.textContent ?? '').not.toContain(address);
    expect(code()).toBeNull();
    expect(document.querySelector('[aria-label="Copy address"]')).toBeNull();
    const places = [...document.querySelectorAll('h1, strong')].filter((node) => node.textContent === address);
    expect(places).toHaveLength(document.querySelector('main') ? 1 : 0);
    expect(document.body.textContent.split(address)).toHaveLength(places.length + 1);
}

/**
 * Expects the overview of an amount without a sure result: a sentence, after it the code with
 * the address alone, the whole address above and under the code, and no exact amount.
 */
export function expectUnsure(address, words = /^This page cannot say for sure what this amount buys, and no payment is returned\.$/) {
    expect(unsureNote().querySelector('p').textContent).toMatch(words);
    expect(before(unsureNote(), code())).toBe(true);
    expect(payment().contains(code())).toBe(true);
    expect(drawnCode(code())).toEqual(codeOf(address));
    expect(document.querySelector('h1').textContent).toBe(address);
    expect(payment().textContent).toContain(address);
    expect(document.body.textContent).not.toMatch(/send exactly/i);
}
