/*********************************************************************
 *
 * Copyright © 2025-2026 Dankest, LLC
 * Based on XChain Platform by Dankest, LLC - https://dankest.llc
 *
 * SPDX-License-Identifier: AGPL-3.0-or-later
 *
 * This file is part of XChain Platform. Licensed under the GNU Affero
 * General Public License v3.0 or later; see LICENSE.md. A commercial
 * license (without AGPL source-disclosure terms) is available -
 * contact legal@dankest.llc.
 *
 ********************************************************************/

import { describe, expect, it } from 'vitest';

import {
  headerValue,
  pageWaitMs,
  rateBudgetFailure,
  rateLimitNotice,
  retryAfterMs,
} from '../e2e/rateLimit.mjs';

describe('rate-limit waits', () => {
  it('reads plain-object header names case-insensitively like Headers', () => {
    const plainHeaders = { 'retry-after': '7' };
    const webHeaders = new Headers({ 'Retry-After': '7' });

    expect(headerValue(plainHeaders, 'Retry-After')).toBe('7');
    expect(headerValue(webHeaders, 'retry-after')).toBe('7');
  });

  it('converts Retry-After seconds to milliseconds', () => {
    expect(retryAfterMs({ 'Retry-After': '7' })).toBe(7000);
  });

  it('converts a future Retry-After date to milliseconds', () => {
    const now = Date.parse('2026-01-01T00:00:00.000Z');
    const retryAt = new Date(now + 5000).toUTCString();

    expect(retryAfterMs({ 'Retry-After': retryAt }, now)).toBe(5000);
  });

  it('floors a past Retry-After date at zero', () => {
    const now = Date.parse('2026-01-01T00:00:05.000Z');
    const retryAt = new Date(now - 5000).toUTCString();

    expect(retryAfterMs({ 'Retry-After': retryAt }, now)).toBe(0);
  });

  it('returns null for unreadable or missing Retry-After values', () => {
    expect(retryAfterMs({ 'Retry-After': 'abc' })).toBeNull();
    expect(retryAfterMs({})).toBeNull();
  });

  it('waits for reset when fewer than 60 requests remain', () => {
    expect(pageWaitMs({
      'RateLimit-Remaining': '59',
      'RateLimit-Reset': '12',
    })).toBe(12000);
  });

  it('does not wait when 60 requests remain', () => {
    expect(pageWaitMs({
      'RateLimit-Remaining': '60',
      'RateLimit-Reset': '12',
    })).toBe(0);
  });

  it('does not wait when the reset header is missing', () => {
    expect(pageWaitMs({ 'RateLimit-Remaining': '59' })).toBe(0);
  });
});

describe('rate-limit notice', () => {
  const countdownText = 'Rate limit reachedTry again in 46 seconds.';
  const readyText = 'Rate limit reachedYou can try again now.';

  it('reads the plural countdown from joined main text', () => {
    expect(rateLimitNotice(countdownText)).toEqual({ secondsLeft: 46 });
  });

  it('reads a singular countdown after the title', () => {
    expect(rateLimitNotice('Rate limit reachedTry again in 1 second.'))
      .toEqual({ secondsLeft: 1 });
  });

  it('reads the ready state as zero seconds left', () => {
    expect(rateLimitNotice(readyText)).toEqual({ secondsLeft: 0 });
  });

  it('keeps an unknown countdown when only the title is present', () => {
    expect(rateLimitNotice('Rate limit reached'))
      .toEqual({ secondsLeft: null });
  });

  it('ignores text without the rate-limit title', () => {
    expect(rateLimitNotice('Normal page text')).toBeNull();
    expect(rateLimitNotice('')).toBeNull();
    expect(rateLimitNotice(undefined)).toBeNull();
  });

  it('returns no failure for normal page text', () => {
    expect(rateBudgetFailure('Normal page text', 'TBTC transaction at 1280px'))
      .toBeNull();
  });

  it('reports the label and countdown for an exhausted budget', () => {
    expect(rateBudgetFailure(countdownText, 'TBTC transaction at 1280px'))
      .toBe('TBTC transaction at 1280px: the run exhausted the API rate budget (an environment fault, not a page fault); main still showed "Rate limit reached" when the ready check timed out with 46 seconds left');
  });

  it('omits the countdown suffix when retry is ready', () => {
    expect(rateBudgetFailure(readyText, 'TBTC transaction at 1280px'))
      .toBe('TBTC transaction at 1280px: the run exhausted the API rate budget (an environment fault, not a page fault); main still showed "Rate limit reached" when the ready check timed out');
  });
});
