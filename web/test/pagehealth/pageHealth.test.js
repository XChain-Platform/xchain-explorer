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
  consoleProblems,
  layoutProblems,
  requestProblems,
  retriedUrls,
  sheetProblems,
} from '../e2e/pageHealth.mjs';

const retriedUrl = 'https://explorer.example/api/tokens';
const rateLimitMessage = 'Failed to load resource: the server responded with a status of 429 ()';

describe('page health', () => {
  it('exempts a recovered 429 response and its matching console error', () => {
    const responses = [
      { url: retriedUrl, status: 429 },
      { url: retriedUrl, status: 200 },
    ];
    const messages = [{
      type: 'error',
      text: rateLimitMessage,
      url: retriedUrl,
    }];

    expect(retriedUrls(responses)).toEqual(new Set([retriedUrl]));
    expect(requestProblems(responses)).toEqual([]);
    expect(consoleProblems(messages, responses)).toEqual([]);
  });

  it('keeps both 429 responses and the console error when retrying never succeeds', () => {
    const responses = [
      { url: retriedUrl, status: 429 },
      { url: retriedUrl, status: 429 },
    ];
    const messages = [{
      type: 'error',
      text: rateLimitMessage,
      url: retriedUrl,
    }];

    expect(retriedUrls(responses)).toEqual(new Set());
    expect(requestProblems(responses)).toEqual([
      `429 ${retriedUrl}`,
      `429 ${retriedUrl}`,
    ]);
    expect(consoleProblems(messages, responses)).toEqual([rateLimitMessage]);
  });

  it('keeps a 429 with no later response', () => {
    const responses = [{ url: retriedUrl, status: 429 }];

    expect(retriedUrls(responses)).toEqual(new Set());
    expect(requestProblems(responses)).toEqual([`429 ${retriedUrl}`]);
  });

  it('does not count a success before a 429 as a retry', () => {
    const responses = [
      { url: retriedUrl, status: 200 },
      { url: retriedUrl, status: 429 },
    ];

    expect(retriedUrls(responses)).toEqual(new Set());
    expect(requestProblems(responses)).toEqual([`429 ${retriedUrl}`]);
  });

  it('names HTTP failures and unanswered requests in arrival order', () => {
    const responses = [
      { url: 'https://explorer.example/missing', status: 404 },
      { url: 'https://explorer.example/broken', status: 500 },
      { url: 'https://explorer.example/offline', status: 0 },
    ];

    expect(requestProblems(responses)).toEqual([
      '404 https://explorer.example/missing',
      '500 https://explorer.example/broken',
      'failed https://explorer.example/offline',
    ]);
  });

  it('keeps other console errors and ignores warnings', () => {
    const messages = [
      { type: 'error', text: 'Uncaught TypeError', url: 'https://explorer.example/' },
      { type: 'warning', text: 'Deprecated API', url: 'https://explorer.example/' },
    ];

    expect(consoleProblems(messages, [])).toEqual(['Uncaught TypeError']);
  });

  it('reports horizontal scroll only when content exceeds the client width', () => {
    expect(layoutProblems({
      width: 390,
      scrollWidth: 391,
      clientWidth: 390,
    })).toEqual(['horizontal scroll at 390 px: 391 > 390']);
    expect(layoutProblems({
      width: 390,
      scrollWidth: 390,
      clientWidth: 390,
    })).toEqual([]);
  });

  it('reports only tab labels containing digits', () => {
    expect(layoutProblems({
      width: 390,
      scrollWidth: 390,
      clientWidth: 390,
      tabLabels: ['History', 'Holders 12', 'Order matches'],
    })).toEqual(['tab label with a digit: Holders 12']);
  });

  it('reports missing sheet items after trimming both lists', () => {
    expect(sheetProblems(
      'Menu',
      ['Home', 'Tokens', 'API'],
      [' Home ', 'API'],
    )).toEqual(['Menu sheet lacks Tokens']);
  });

  it('does not mutate any input arrays', () => {
    const responses = [
      { url: retriedUrl, status: 429 },
      { url: retriedUrl, status: 200 },
    ];
    const messages = [{
      type: 'error',
      text: rateLimitMessage,
      url: retriedUrl,
    }];
    const tabLabels = ['History', 'Holders 12'];
    const expected = ['Home', 'Tokens'];
    const shown = [' Home '];

    const responsesBefore = structuredClone(responses);
    retriedUrls(responses);
    expect(responses).toEqual(responsesBefore);
    requestProblems(responses);
    expect(responses).toEqual(responsesBefore);

    const messagesBefore = structuredClone(messages);
    consoleProblems(messages, responses);
    expect(messages).toEqual(messagesBefore);
    expect(responses).toEqual(responsesBefore);

    const tabLabelsBefore = structuredClone(tabLabels);
    layoutProblems({
      width: 390,
      scrollWidth: 390,
      clientWidth: 390,
      tabLabels,
    });
    expect(tabLabels).toEqual(tabLabelsBefore);

    const expectedBefore = structuredClone(expected);
    const shownBefore = structuredClone(shown);
    sheetProblems('Menu', expected, shown);
    expect(expected).toEqual(expectedBefore);
    expect(shown).toEqual(shownBefore);
  });
});
