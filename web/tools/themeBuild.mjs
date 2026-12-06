// Copyright © 2025–2026 Dankest, LLC
// Based on XChain Platform by Dankest, LLC – https://dankest.llc
//
// SPDX-License-Identifier: AGPL-3.0-or-later
//
// This file is part of XChain Platform. Licensed under the GNU Affero
// General Public License v3.0 or later; see LICENSE.md. A commercial
// license (without AGPL source-disclosure terms) is available -
// contact legal@dankest.llc.

import fs from 'node:fs';
import path from 'node:path';

function validatorReason(result) {
  if (result?.ok) return null;
  const errors = Array.isArray(result?.errors) ? result.errors : [result?.errors];
  const details = errors
    .filter((error) => error != null && error !== '')
    .map((error) => (typeof error === 'string' ? error : JSON.stringify(error)))
    .join('; ');
  return details ? `validation failed: ${details}` : 'validation failed';
}

function inspectTheme({ fileName, source, validate }) {
  let theme;
  try {
    theme = JSON.parse(source.toString('utf8'));
  } catch (error) {
    return { fileName, reason: `invalid JSON: ${error.message}` };
  }

  let reason;
  try {
    reason = validatorReason(validate(theme));
  } catch (error) {
    reason = `validation failed: ${error.message}`;
  }

  const expectedId = fileName.slice(0, -'.json'.length);
  const metadataErrors = [];
  if (typeof theme?.id !== 'string' || theme.id !== expectedId) {
    metadataErrors.push(`id must equal ${JSON.stringify(expectedId)}`);
  }
  if (typeof theme?.name !== 'string' || theme.name.trim() === '') {
    metadataErrors.push('name must be a non-empty string');
  }

  const reasons = [reason, ...metadataErrors].filter(Boolean);
  if (reasons.length > 0) return { fileName, reason: reasons.join('; ') };
  return { fileName, source, theme };
}

export function buildThemeFiles({ srcDir, outDir, validate }) {
  const fileNames = fs.readdirSync(srcDir, { withFileTypes: true })
    .filter((entry) => entry.isFile() && entry.name.endsWith('.json'))
    .map((entry) => entry.name)
    .sort();

  if (fileNames.length === 0) {
    throw new Error('Theme build failed: no .json theme files found');
  }

  const inspected = fileNames.map((fileName) => inspectTheme({
    fileName,
    source: fs.readFileSync(path.join(srcDir, fileName)),
    validate,
  }));
  const failures = inspected.filter(({ reason }) => reason);
  if (failures.length > 0) {
    const details = failures.map(({ fileName, reason }) => `${fileName}: ${reason}`);
    throw new Error(`Theme build failed:\n${details.join('\n')}`);
  }

  const list = inspected.map(({ theme }) => ({ id: theme.id, name: theme.name }));
  fs.mkdirSync(outDir, { recursive: true });
  for (const { fileName, source } of inspected) {
    fs.writeFileSync(path.join(outDir, fileName), source);
  }
  fs.writeFileSync(path.join(outDir, 'index.json'), `${JSON.stringify(list, null, 2)}\n`);
  return list;
}
