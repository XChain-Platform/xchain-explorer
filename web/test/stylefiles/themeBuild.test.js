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
import os from 'node:os';
import path from 'node:path';
import { afterEach, describe, expect, it, vi } from 'vitest';

import { buildThemeFiles } from '../../tools/themeBuild.mjs';

const temporaryDirectories = [];

function freshDirectories() {
  const root = fs.mkdtempSync(path.join(os.tmpdir(), 'xchain-theme-build-'));
  const srcDir = path.join(root, 'source');
  const outDir = path.join(root, 'output');
  fs.mkdirSync(srcDir);
  temporaryDirectories.push(root);
  return { srcDir, outDir };
}

function writeTheme(srcDir, fileName, source) {
  fs.writeFileSync(path.join(srcDir, fileName), source);
}

afterEach(() => {
  for (const directory of temporaryDirectories.splice(0)) {
    fs.rmSync(directory, { recursive: true, force: true });
  }
});

describe('buildThemeFiles', () => {
  it('copies valid themes byte for byte and writes a sorted index', () => {
    const { srcDir, outDir } = freshDirectories();
    const midnight = '{\n    "id" : "midnight",\n  "name" :  "Midnight"\n}\n';
    const paper = JSON.stringify({ id: 'paper', name: 'Paper' });
    writeTheme(srcDir, 'paper.json', paper);
    writeTheme(srcDir, 'README.md', 'Theme documentation');
    writeTheme(srcDir, 'midnight.json', midnight);
    const validate = vi.fn(() => ({ ok: true, errors: [] }));

    const list = buildThemeFiles({ srcDir, outDir, validate });

    expect(list).toEqual([
      { id: 'midnight', name: 'Midnight' },
      { id: 'paper', name: 'Paper' },
    ]);
    expect(fs.readFileSync(path.join(outDir, 'midnight.json'), 'utf8')).toBe(midnight);
    expect(fs.readFileSync(path.join(outDir, 'paper.json'), 'utf8')).toBe(paper);
    expect(JSON.parse(fs.readFileSync(path.join(outDir, 'index.json'), 'utf8'))).toEqual(list);
    expect(fs.readFileSync(path.join(outDir, 'index.json'), 'utf8').endsWith('\n')).toBe(true);
    expect(fs.existsSync(path.join(outDir, 'README.md'))).toBe(false);
    expect(validate).toHaveBeenCalledTimes(2);
  });

  it('reports validator errors without creating output', () => {
    const { srcDir, outDir } = freshDirectories();
    writeTheme(srcDir, 'paper.json', JSON.stringify({ id: 'paper', name: 'Paper' }));
    const validate = vi.fn(() => ({ ok: false, errors: ['missing dark mode'] }));

    expect(() => buildThemeFiles({ srcDir, outDir, validate }))
      .toThrow(/paper\.json[\s\S]*missing dark mode/);
    expect(fs.existsSync(outDir)).toBe(false);
    expect(validate).toHaveBeenCalledTimes(1);
  });

  it('reports invalid JSON with its file name', () => {
    const { srcDir, outDir } = freshDirectories();
    writeTheme(srcDir, 'broken.json', '{ nope');
    const validate = vi.fn(() => ({ ok: true }));

    expect(() => buildThemeFiles({ srcDir, outDir, validate })).toThrow(/broken\.json/);
    expect(validate).not.toHaveBeenCalled();
    expect(fs.existsSync(outDir)).toBe(false);
  });

  it('rejects an id that differs from the file name', () => {
    const { srcDir, outDir } = freshDirectories();
    writeTheme(srcDir, 'paper.json', JSON.stringify({ id: 'midnight', name: 'Paper' }));
    const validate = vi.fn(() => ({ ok: true }));

    expect(() => buildThemeFiles({ srcDir, outDir, validate }))
      .toThrow(/paper\.json[\s\S]*id must equal "paper"/);
    expect(validate).toHaveBeenCalledTimes(1);
    expect(fs.existsSync(outDir)).toBe(false);
  });

  it('rejects a missing or empty theme name', () => {
    const { srcDir, outDir } = freshDirectories();
    writeTheme(srcDir, 'paper.json', JSON.stringify({ id: 'paper', name: '  ' }));

    expect(() => buildThemeFiles({ srcDir, outDir, validate: () => ({ ok: true }) }))
      .toThrow(/paper\.json[\s\S]*name must be a non-empty string/);
    expect(fs.existsSync(outDir)).toBe(false);
  });

  it('rejects an empty source directory', () => {
    const { srcDir, outDir } = freshDirectories();
    const validate = vi.fn();

    expect(() => buildThemeFiles({ srcDir, outDir, validate })).toThrow(/no \.json theme files/);
    expect(validate).not.toHaveBeenCalled();
    expect(fs.existsSync(outDir)).toBe(false);
  });
});
