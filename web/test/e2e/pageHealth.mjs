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

export function retriedUrls(responses) {
  const pending = new Set();
  const retried = new Set();

  for (const { url, status } of responses) {
    if (status === 429) {
      pending.add(url);
    } else if (
      pending.has(url)
      && typeof status === 'number'
      && status >= 200
      && status <= 399
    ) {
      retried.add(url);
    }
  }

  return retried;
}

export function requestProblems(responses) {
  const retried = retriedUrls(responses);

  return responses.flatMap(({ url, status }) => {
    if (status === 429 && retried.has(url)) return [];
    if (!(typeof status === 'number' && status >= 100)) return [`failed ${url}`];
    if (status >= 400) return [`${status} ${url}`];
    return [];
  });
}

export function consoleProblems(messages, responses) {
  const retried = retriedUrls(responses);

  return messages.flatMap(({ type, text, url }) => {
    if (type !== 'error') return [];
    if (text.includes('status of 429') && retried.has(url)) return [];
    return [text];
  });
}

export function layoutProblems({
  width,
  scrollWidth,
  clientWidth,
  tabLabels = [],
}) {
  const problems = [];

  if (scrollWidth > clientWidth) {
    problems.push(`horizontal scroll at ${width} px: ${scrollWidth} > ${clientWidth}`);
  }

  for (const label of tabLabels) {
    if (/\d/.test(label)) problems.push(`tab label with a digit: ${label}`);
  }

  return problems;
}

export function sheetProblems(name, expected, shown) {
  return expected.flatMap((item) => (
    shown.some((entry) => entry.trim() === item.trim())
      ? []
      : [`${name} sheet lacks ${item}`]
  ));
}
