// Copyright © 2025–2026 Dankest, LLC
// Based on XChain Platform by Dankest, LLC – https://dankest.llc
//
// SPDX-License-Identifier: AGPL-3.0-or-later
//
// This file is part of XChain Platform. Licensed under the GNU Affero
// General Public License v3.0 or later; see LICENSE.md. A commercial
// license (without AGPL source-disclosure terms) is available -
// contact legal@dankest.llc.

export function pickThemeSource({ search, indexIds, storedId, config }) {
  const requestedId = new URLSearchParams(search).get('theme');

  if (indexIds.has(requestedId)) {
    return { kind: 'id', id: requestedId, remember: true };
  }

  if (indexIds.has(storedId)) {
    return { kind: 'id', id: storedId, remember: false };
  }

  const file = config?.theme?.file;
  if (typeof file === 'string' && /^\/(?!\/)/.test(file) && !file.includes(':')) {
    return { kind: 'file', path: file };
  }

  const defaultId = config?.theme?.default;
  if (typeof defaultId === 'string' && defaultId.length > 0) {
    return { kind: 'id', id: defaultId, remember: false };
  }

  return null;
}

export function colorMode(matchMedia) {
  if (typeof matchMedia !== 'function') {
    return 'light';
  }

  return matchMedia('(prefers-color-scheme: dark)').matches ? 'dark' : 'light';
}

export function applyThemeTokens(root, theme, mode, validate) {
  const validation = validate(theme);
  if (!validation.ok) {
    return { applied: false, errors: validation.errors };
  }

  const tokens = theme?.modes?.[mode]?.tokens;
  if (tokens === null || typeof tokens !== 'object' || Array.isArray(tokens)) {
    return { applied: false, errors: [`missing mode ${mode}`] };
  }

  let count = 0;
  for (const [name, value] of Object.entries(tokens)) {
    if (!name.startsWith('--xc-')) {
      continue;
    }

    root.style.setProperty(name, value);
    count += 1;
  }

  root.setAttribute('data-xc-theme', mode);
  return { applied: true, count };
}
