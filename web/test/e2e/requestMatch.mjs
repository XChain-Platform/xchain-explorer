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

function escapeRegex(value) {
  return value.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
}

function mixedSegmentMatches(templateSegment, pathnameSegment) {
  let pattern = '';
  let cursor = 0;

  for (const match of templateSegment.matchAll(/\{[^{}]+\}/g)) {
    pattern += escapeRegex(templateSegment.slice(cursor, match.index));
    pattern += '[^/]+';
    cursor = match.index + match[0].length;
  }

  pattern += escapeRegex(templateSegment.slice(cursor));
  return new RegExp(`^${pattern}$`).test(pathnameSegment);
}

export function templateMatches(template, pathname, isCoin) {
  const templateSegments = template.split('/');
  const pathnameSegments = pathname.split('/');
  if (templateSegments.length !== pathnameSegments.length) return false;

  return templateSegments.every((templateSegment, index) => {
    const pathnameSegment = pathnameSegments[index];

    if (templateSegment === '{COIN}') return isCoin(pathnameSegment);
    if (/^\{[^{}]+\}$/.test(templateSegment)) return pathnameSegment !== '';
    if (/\{[^{}]+\}/.test(templateSegment)) {
      return mixedSegmentMatches(templateSegment, pathnameSegment);
    }

    return templateSegment === pathnameSegment;
  });
}

export function classifyRequest(url, {
  origin,
  templates,
  exceptions,
  isCoin,
}) {
  const requestUrl = new URL(url);
  if (requestUrl.origin !== origin) return { kind: 'external' };

  for (const [name, template] of Object.entries(templates)) {
    if (templateMatches(template, requestUrl.pathname, isCoin)) {
      return { kind: 'api', name };
    }
  }

  for (const template of exceptions) {
    if (templateMatches(template, requestUrl.pathname, isCoin)) {
      return { kind: 'exception', template };
    }
  }

  const segments = requestUrl.pathname.split('/').filter(Boolean);
  if (
    segments[1] === 'api'
    || requestUrl.pathname.startsWith('/icon/')
    || requestUrl.pathname === '/relay'
  ) {
    return { kind: 'unmatched' };
  }

  return { kind: 'static' };
}
