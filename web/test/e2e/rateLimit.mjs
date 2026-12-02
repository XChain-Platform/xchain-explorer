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

export function headerValue(headers, name) {
  if (headers == null || typeof name !== 'string') return null;

  const normalizedName = name.toLowerCase();
  if (typeof headers.get === 'function') {
    try {
      const value = headers.get(normalizedName);
      return value == null ? null : value;
    } catch {
      return null;
    }
  }

  if (typeof headers !== 'object') return null;

  for (const [key, value] of Object.entries(headers)) {
    if (key.toLowerCase() === normalizedName) {
      return value == null ? null : value;
    }
  }

  return null;
}

export function rateLimitNotice(text) {
  if (typeof text !== 'string' || !text.includes('Rate limit reached')) {
    return null;
  }

  const countdown = text.match(/Try again in (\d+) seconds?\b/);
  if (countdown) return { secondsLeft: Number(countdown[1]) };
  if (text.includes('You can try again now.')) return { secondsLeft: 0 };

  return { secondsLeft: null };
}

export function rateBudgetFailure(mainText, label) {
  const notice = rateLimitNotice(mainText);
  if (notice == null) return null;

  const message = `${label}: the run exhausted the API rate budget (an environment fault, not a page fault); main still showed "Rate limit reached" when the ready check timed out`;
  return notice.secondsLeft > 0
    ? `${message} with ${notice.secondsLeft} seconds left`
    : message;
}

export function retryAfterMs(headers, now = Date.now()) {
  const value = headerValue(headers, 'Retry-After');
  if (value == null) return null;

  let normalizedValue;
  try {
    normalizedValue = String(value).trim();
  } catch {
    return null;
  }

  if (/^\d+$/.test(normalizedValue)) {
    const seconds = Number(normalizedValue);
    return Number.isSafeInteger(seconds) ? seconds * 1000 : null;
  }

  const httpDate = /^(?:[A-Z][a-z]{2}, \d{2} [A-Z][a-z]{2} \d{4} \d{2}:\d{2}:\d{2} GMT|[A-Z][a-z]+, \d{2}-[A-Z][a-z]{2}-\d{2} \d{2}:\d{2}:\d{2} GMT|[A-Z][a-z]{2} [A-Z][a-z]{2} [ \d]\d \d{2}:\d{2}:\d{2} \d{4})$/;
  if (!httpDate.test(normalizedValue)) return null;

  const retryAt = Date.parse(normalizedValue);
  return Number.isFinite(retryAt) ? Math.max(0, retryAt - now) : null;
}

export function pageWaitMs(headers) {
  const remainingValue = headerValue(headers, 'RateLimit-Remaining');
  const resetValue = headerValue(headers, 'RateLimit-Reset');
  if (remainingValue == null || resetValue == null) return 0;

  let normalizedRemaining;
  let normalizedReset;
  try {
    normalizedRemaining = String(remainingValue).trim();
    normalizedReset = String(resetValue).trim();
  } catch {
    return 0;
  }

  if (normalizedRemaining === '' || normalizedReset === '') return 0;

  const remaining = Number(normalizedRemaining);
  const reset = Number(normalizedReset);
  if (!Number.isFinite(remaining) || remaining >= 60) return 0;
  if (!Number.isFinite(reset) || reset < 0) return 0;

  return reset * 1000;
}
