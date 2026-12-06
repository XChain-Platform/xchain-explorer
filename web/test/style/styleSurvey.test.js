// @vitest-environment node
// Copyright (c) 2025-2026 Dankest, LLC
// Based on XChain Platform by Dankest, LLC - https://dankest.llc
//
// SPDX-License-Identifier: AGPL-3.0-or-later

import { execFile } from 'node:child_process';
import { mkdtempSync, mkdirSync, readFileSync, rmSync } from 'node:fs';
import { createServer } from 'node:http';
import { join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { promisify } from 'node:util';
import { afterEach, describe, expect, it } from 'vitest';

const run = promisify(execFile);
const temporaryDirectories = [];

afterEach(() => {
    for (const directory of temporaryDirectories.splice(0)) {
        rmSync(directory, { recursive: true, force: true });
    }
});

describe('style survey', () => {
    it('measures both fixture cards in every viewport and color scheme', async () => {
        const scratchRoot = resolve(process.cwd(), 'tmp');
        mkdirSync(scratchRoot, { recursive: true });
        const outputDirectory = mkdtempSync(join(scratchRoot, 'style-survey-'));
        temporaryDirectories.push(outputDirectory);
        const jsonPath = join(outputDirectory, 'survey.json');
        const markdownPath = join(outputDirectory, 'survey.md');
        const fixturePath = fileURLToPath(new URL('./fixtures/two-cards.html', import.meta.url));

        await run(process.execPath, [
            resolve(process.cwd(), 'web/tools/style-survey.mjs'),
            '--json', jsonPath,
            '--markdown', markdownPath,
            fixturePath,
        ], { timeout: 120_000 });

        const report = JSON.parse(readFileSync(jsonPath, 'utf8'));
        expect(report.widths).toEqual([1280, 1600, 390]);
        expect(report.themes).toEqual(['light', 'dark']);
        expect(report.measurements).toHaveLength(6);
        for (const measurement of report.measurements) {
            expect(measurement.components.card).toHaveLength(2);
            for (const card of measurement.components.card) {
                expect(card.borderRadius).toEqual({
                    topLeft: '12px',
                    topRight: '12px',
                    bottomRight: '12px',
                    bottomLeft: '12px',
                });
                expect(card.padding).toEqual({
                    top: '16px',
                    right: '16px',
                    bottom: '16px',
                    left: '16px',
                });
                expect(card.colors.background.customProperty).toBe('--xc-card-bg');
                expect(card.colors.borderTop.customProperty).toBe('--xc-card-border');
                expect(card.colors.text.customProperty).toBe('--xc-card-text');
            }
        }
        expect(report.summary.card['borderRadius.topLeft']).toEqual({ '12px': 12 });
        expect(report.summary.card['padding.top']).toEqual({ '16px': 12 });
        expect(readFileSync(markdownPath, 'utf8')).toContain('| borderRadius.topLeft | 12px | 12 |');
    }, 120_000);

    it('waits for a card rendered after an HTTP page loads', async () => {
        const scratchRoot = resolve(process.cwd(), 'tmp');
        mkdirSync(scratchRoot, { recursive: true });
        const outputDirectory = mkdtempSync(join(scratchRoot, 'style-survey-late-'));
        temporaryDirectories.push(outputDirectory);
        const jsonPath = join(outputDirectory, 'survey.json');
        const markdownPath = join(outputDirectory, 'survey.md');
        const fixturePath = fileURLToPath(new URL('./fixtures/late-card.html', import.meta.url));
        const fixture = readFileSync(fixturePath);
        const server = createServer((_request, response) => {
            response.writeHead(200, { 'Content-Type': 'text/html; charset=utf-8' });
            response.end(fixture);
        });

        await new Promise((resolveListen, rejectListen) => {
            server.once('error', rejectListen);
            server.listen(0, '127.0.0.1', resolveListen);
        });

        try {
            const { port } = server.address();
            await run(process.execPath, [
                resolve(process.cwd(), 'web/tools/style-survey.mjs'),
                '--json', jsonPath,
                '--markdown', markdownPath,
                `http://127.0.0.1:${port}/late-card.html`,
            ], { timeout: 120_000 });
        } finally {
            await new Promise((resolveClose, rejectClose) => {
                server.close((error) => (error ? rejectClose(error) : resolveClose()));
            });
        }

        const report = JSON.parse(readFileSync(jsonPath, 'utf8'));
        expect(report.measurements).toHaveLength(6);
        for (const measurement of report.measurements) {
            expect(measurement.components.card).toHaveLength(1);
            expect(measurement.components.card[0].borderRadius).toEqual({
                topLeft: '12px',
                topRight: '12px',
                bottomRight: '12px',
                bottomLeft: '12px',
            });
            expect(measurement.components.card[0].padding).toEqual({
                top: '16px',
                right: '16px',
                bottom: '16px',
                left: '16px',
            });
        }
    }, 120_000);
});
