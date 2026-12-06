// Copyright (c) 2025-2026 Dankest, LLC
// Based on XChain Platform by Dankest, LLC - https://dankest.llc
//
// SPDX-License-Identifier: AGPL-3.0-or-later

import { createRequire } from 'node:module';
import { mkdir, writeFile } from 'node:fs/promises';
import { dirname, resolve } from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';

const require = createRequire(import.meta.url);
const playwrightPath = process.env.PLAYWRIGHT_PATH
    || resolve(dirname(fileURLToPath(import.meta.url)), '../../../xchain-wallet/node_modules/playwright');
const { chromium } = require(playwrightPath);

const COMPONENTS = [
    { name: 'card', selector: '[class*="_card_"]' },
    { name: 'panel', selector: '[class*="_panel_"]' },
    { name: 'tabBar', selector: '[role=tablist]' },
    { name: 'table', selector: 'table' },
    { name: 'button', selector: 'button' },
    { name: 'badge', selector: '[class*="_badge_"]' },
    { name: 'input', selector: 'input,select' },
    { name: 'heading', selector: 'h1,h2,h3' },
    { name: 'container', selector: 'main' },
];
const WIDTHS = [1280, 1600, 390];
const THEMES = ['light', 'dark'];

function parseArguments(argv) {
    const options = {
        json: resolve('style-survey.json'),
        markdown: resolve('style-survey.md'),
        inputs: [],
    };

    for (let index = 0; index < argv.length; index += 1) {
        const argument = argv[index];
        if (argument === '--json' || argument === '--markdown') {
            const value = argv[index + 1];
            if (!value) throw new Error(`${argument} requires a path`);
            options[argument.slice(2)] = resolve(value);
            index += 1;
        } else if (argument.startsWith('-')) {
            throw new Error(`unknown option: ${argument}`);
        } else {
            options.inputs.push(argument);
        }
    }

    if (options.inputs.length === 0) {
        throw new Error('usage: node web/tools/style-survey.mjs [--json path] [--markdown path] <url-or-file> [...]');
    }
    return options;
}

function inputUrl(input) {
    try {
        const url = new URL(input);
        if (['file:', 'http:', 'https:'].includes(url.protocol)) return url.href;
    } catch {
        return pathToFileURL(resolve(input)).href;
    }
    throw new Error(`unsupported URL: ${input}`);
}

async function measurePage(page) {
    return page.evaluate((components) => {
        const rootStyle = getComputedStyle(document.documentElement);
        const colorProbe = document.createElement('span');
        colorProbe.hidden = true;
        document.documentElement.append(colorProbe);

        const normalizeColor = (value) => {
            colorProbe.style.color = '';
            colorProbe.style.color = value;
            return colorProbe.style.color ? getComputedStyle(colorProbe).color : null;
        };
        const colorsToProperties = new Map();
        for (const property of rootStyle) {
            if (!property.startsWith('--xc-')) continue;
            const normalized = normalizeColor(rootStyle.getPropertyValue(property).trim());
            if (!normalized) continue;
            const properties = colorsToProperties.get(normalized) ?? [];
            properties.push(property);
            colorsToProperties.set(normalized, properties);
        }

        const colorValue = (value) => {
            const normalized = normalizeColor(value) ?? value;
            const customProperties = [...(colorsToProperties.get(normalized) ?? [])].sort();
            return {
                value,
                customProperty: customProperties[0] ?? null,
                customProperties,
            };
        };
        const labelIcons = (element) => {
            const selector = [
                '[role="tab"]',
                '[role="menuitem"]',
                '[role="menuitemcheckbox"]',
                '[role="menuitemradio"]',
                '[role="menu"] a',
                '[role="menu"] button',
            ].join(',');
            const labels = [];
            if (element.matches(selector)) labels.push(element);
            labels.push(...element.querySelectorAll(selector));
            return [...new Set(labels)].map((label) => ({
                label: label.textContent.replace(/\s+/g, ' ').trim(),
                hasSvgBeside: Boolean(label.querySelector('svg')),
            }));
        };

        const result = {};
        for (const component of components) {
            result[component.name] = [...document.querySelectorAll(component.selector)].map((element, index) => {
                const style = getComputedStyle(element);
                return {
                    selector: component.selector,
                    index,
                    borderRadius: {
                        topLeft: style.borderTopLeftRadius,
                        topRight: style.borderTopRightRadius,
                        bottomRight: style.borderBottomRightRadius,
                        bottomLeft: style.borderBottomLeftRadius,
                    },
                    padding: {
                        top: style.paddingTop,
                        right: style.paddingRight,
                        bottom: style.paddingBottom,
                        left: style.paddingLeft,
                    },
                    gaps: {
                        row: style.rowGap,
                        column: style.columnGap,
                    },
                    fontSize: style.fontSize,
                    fontWeight: style.fontWeight,
                    colors: {
                        text: colorValue(style.color),
                        background: colorValue(style.backgroundColor),
                        borderTop: colorValue(style.borderTopColor),
                        borderRight: colorValue(style.borderRightColor),
                        borderBottom: colorValue(style.borderBottomColor),
                        borderLeft: colorValue(style.borderLeftColor),
                    },
                    borderStyle: {
                        top: style.borderTopStyle,
                        right: style.borderRightStyle,
                        bottom: style.borderBottomStyle,
                        left: style.borderLeftStyle,
                    },
                    svgBesideLabel: labelIcons(element),
                };
            });
        }
        colorProbe.remove();
        return result;
    }, COMPONENTS);
}

function addCount(summary, component, property, value) {
    const propertyCounts = summary[component][property] ?? {};
    const key = value === null ? 'null' : String(value);
    propertyCounts[key] = (propertyCounts[key] ?? 0) + 1;
    summary[component][property] = propertyCounts;
}

function countObject(summary, component, value, path = '') {
    if (Array.isArray(value)) {
        for (const item of value) countObject(summary, component, item, path);
        return;
    }
    if (value && typeof value === 'object') {
        for (const [key, child] of Object.entries(value)) {
            if (['index', 'selector', 'label', 'customProperties'].includes(key)) continue;
            countObject(summary, component, child, path ? `${path}.${key}` : key);
        }
        return;
    }
    if (path) addCount(summary, component, path, value);
}

function summarize(measurements) {
    const summary = Object.fromEntries(COMPONENTS.map(({ name }) => [name, {}]));
    for (const measurement of measurements) {
        for (const [component, samples] of Object.entries(measurement.components)) {
            for (const sample of samples) countObject(summary, component, sample);
        }
    }
    return summary;
}

function markdownCell(value) {
    return String(value).replaceAll('|', '\\|').replaceAll('\n', ' ');
}

function markdownSummary(report) {
    const lines = ['# Style survey', ''];
    for (const { name } of COMPONENTS) {
        lines.push(`## ${name}`, '', '| Property | Value | Count |', '| --- | --- | ---: |');
        const properties = report.summary[name];
        const rows = Object.entries(properties).flatMap(([property, counts]) => (
            Object.entries(counts).map(([value, count]) => [property, value, count])
        ));
        if (rows.length === 0) {
            lines.push('| _No matches_ | | 0 |');
        } else {
            for (const [property, value, count] of rows) {
                lines.push(`| ${markdownCell(property)} | ${markdownCell(value)} | ${count} |`);
            }
        }
        lines.push('');
    }
    return `${lines.join('\n')}\n`;
}

async function runSurvey(inputs) {
    const urls = inputs.map(inputUrl);
    const browser = await chromium.launch({ headless: true });
    const measurements = [];
    try {
        for (const url of urls) {
            for (const width of WIDTHS) {
                for (const theme of THEMES) {
                    const context = await browser.newContext({
                        colorScheme: theme,
                        viewport: { width, height: 900 },
                    });
                    try {
                        const page = await context.newPage();
                        await page.goto(url, { waitUntil: 'load' });
                        if (url.startsWith('http://') || url.startsWith('https://')) {
                            await page.waitForSelector(
                                'main [class*="_card_"], main [class*="_panel_"], main table',
                                { timeout: 60_000 },
                            );
                            await page.waitForTimeout(1_500);
                        }
                        await page.evaluate(() => new Promise((done) => {
                            requestAnimationFrame(() => requestAnimationFrame(done));
                        }));
                        measurements.push({
                            url,
                            width,
                            theme,
                            components: await measurePage(page),
                        });
                    } finally {
                        await context.close();
                    }
                }
            }
        }
    } finally {
        await browser.close();
    }

    return {
        urls,
        widths: WIDTHS,
        themes: THEMES,
        measurements,
        summary: summarize(measurements),
    };
}

async function main() {
    const options = parseArguments(process.argv.slice(2));
    const report = await runSurvey(options.inputs);
    await Promise.all([
        mkdir(dirname(options.json), { recursive: true })
            .then(() => writeFile(options.json, `${JSON.stringify(report, null, 2)}\n`)),
        mkdir(dirname(options.markdown), { recursive: true })
            .then(() => writeFile(options.markdown, markdownSummary(report))),
    ]);
    process.stdout.write(`JSON: ${options.json}\nMarkdown: ${options.markdown}\n`);
}

main().catch((error) => {
    process.stderr.write(`${error.stack ?? error.message}\n`);
    process.exitCode = 1;
});
