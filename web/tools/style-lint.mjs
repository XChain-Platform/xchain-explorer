// Copyright (c) 2025-2026 Dankest, LLC
// Based on XChain Platform by Dankest, LLC - https://dankest.llc
//
// SPDX-License-Identifier: AGPL-3.0-or-later

import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

export const FINDING_KINDS = Object.freeze([
    'square-corners',
    'off-token-colors',
    'page-padding',
    'raw-tables',
    'missing-icons',
]);

const DATA_TABLE_PATH = 'web/src/parts/DataTable.jsx';
const DATA_MENU_PATH = 'web/src/shell/dataMenu.js';
const COLOR_LITERAL = /#[0-9a-f]{8}\b|#[0-9a-f]{6}\b|#[0-9a-f]{4}\b|#[0-9a-f]{3}\b|\b(?:rgb|rgba|hsl|hsla)\([^)]*\)/gi;

function lineNumber(text, index) {
    return text.slice(0, index).split('\n').length;
}

function blankComments(text) {
    return text.replace(/\/\*[\s\S]*?\*\//g, (comment) => comment.replace(/[^\n]/g, ' '));
}

function blankCodeLiterals(text) {
    const output = [...text];
    let quote = null;
    let escaped = false;
    let lineComment = false;
    let blockComment = false;
    const blank = (index) => {
        if (output[index] !== '\n') output[index] = ' ';
    };

    for (let index = 0; index < text.length; index += 1) {
        const character = text[index];
        const next = text[index + 1];
        if (lineComment) {
            blank(index);
            if (character === '\n') lineComment = false;
        } else if (blockComment) {
            blank(index);
            if (character === '*' && next === '/') {
                blank(index + 1);
                blockComment = false;
                index += 1;
            }
        } else if (quote) {
            blank(index);
            if (escaped) escaped = false;
            else if (character === '\\') escaped = true;
            else if (character === quote) quote = null;
        } else if (character === '/' && next === '/') {
            blank(index);
            blank(index + 1);
            lineComment = true;
            index += 1;
        } else if (character === '/' && next === '*') {
            blank(index);
            blank(index + 1);
            blockComment = true;
            index += 1;
        } else if (character === '"' || character === "'" || character === '`') {
            blank(index);
            quote = character;
        }
    }
    return output.join('');
}

function sorted(findings) {
    return findings.sort((left, right) => (
        left.path.localeCompare(right.path)
        || left.line - right.line
        || left.kind.localeCompare(right.kind)
    ));
}

export function readSourceEntries(sourceRoot, prefix = 'web/src') {
    const entries = [];

    function walk(directory, relativeDirectory = '') {
        for (const entry of fs.readdirSync(directory, { withFileTypes: true })) {
            const relativePath = relativeDirectory
                ? `${relativeDirectory}/${entry.name}`
                : entry.name;
            const absolutePath = path.join(directory, entry.name);
            if (entry.isDirectory()) {
                walk(absolutePath, relativePath);
            } else if (entry.isFile()) {
                entries.push({
                    path: prefix ? `${prefix}/${relativePath}` : relativePath,
                    text: fs.readFileSync(absolutePath, 'utf8'),
                });
            }
        }
    }

    walk(sourceRoot);
    return entries.sort((left, right) => left.path.localeCompare(right.path));
}

function cssRules(text) {
    const source = blankComments(text);
    const rules = [];
    const rulePattern = /([^{}]+)\{([^{}]*)\}/g;
    let match;
    while ((match = rulePattern.exec(source)) !== null) {
        const selector = match[1].trim();
        if (!selector || selector.startsWith('@')) continue;
        const body = match[2];
        const bodyOffset = match.index + match[0].indexOf(body);
        const declarations = [];
        const declarationPattern = /([a-z-]+)\s*:\s*([^;{}]+)(?:;|$)/gi;
        let declaration;
        while ((declaration = declarationPattern.exec(body)) !== null) {
            const rawValue = declaration[2];
            const leadingWhitespace = rawValue.search(/\S/);
            const valueOffset = bodyOffset
                + declaration.index
                + declaration[0].indexOf(rawValue)
                + Math.max(0, leadingWhitespace);
            declarations.push({
                property: declaration[1].toLowerCase(),
                value: rawValue.trim(),
                offset: bodyOffset + declaration.index,
                valueOffset,
            });
        }
        rules.push({ selector, declarations });
    }
    return rules;
}

function findCssFindings(entry) {
    if (!entry.path.endsWith('.module.css')) return [];
    const findings = [];
    const hasXcToken = /--xc-[\w-]+/i.test(blankComments(entry.text));
    for (const rule of cssRules(entry.text)) {
        const classes = [...rule.selector.matchAll(/\.([_a-z][\w-]*)/gi)].map((match) => match[1]);
        const roundedComponent = classes.find((name) => (
            name.toLowerCase() !== 'tabs' && /(card|panel|bar)/i.test(name)
        ));
        const pageSelector = classes.includes('page');

        for (const declaration of rule.declarations) {
            if (roundedComponent
                && declaration.property === 'border-radius'
                && /^0(?:[a-z%]+)?(?:\s*!important)?$/i.test(declaration.value)) {
                findings.push({
                    kind: 'square-corners',
                    path: entry.path,
                    line: lineNumber(entry.text, declaration.offset),
                    selector: `.${roundedComponent}`,
                    value: declaration.value,
                });
            }

            if (pageSelector && [
                'padding',
                'padding-left',
                'padding-right',
                'padding-inline',
                'padding-inline-start',
                'padding-inline-end',
            ].includes(declaration.property)) {
                findings.push({
                    kind: 'page-padding',
                    path: entry.path,
                    line: lineNumber(entry.text, declaration.offset),
                    selector: '.page',
                    property: declaration.property,
                    value: declaration.value,
                });
            }

            if (hasXcToken) {
                COLOR_LITERAL.lastIndex = 0;
                let color;
                while ((color = COLOR_LITERAL.exec(declaration.value)) !== null) {
                    findings.push({
                        kind: 'off-token-colors',
                        path: entry.path,
                        line: lineNumber(entry.text, declaration.valueOffset + color.index),
                        property: declaration.property,
                        value: color[0],
                    });
                }
            }
        }
    }
    return findings;
}

function scanCode(text, onBrace) {
    const stack = [];
    let quote = null;
    let escaped = false;
    let lineComment = false;
    let blockComment = false;

    for (let index = 0; index < text.length; index += 1) {
        const character = text[index];
        const next = text[index + 1];
        if (lineComment) {
            if (character === '\n') lineComment = false;
            continue;
        }
        if (blockComment) {
            if (character === '*' && next === '/') {
                blockComment = false;
                index += 1;
            }
            continue;
        }
        if (quote) {
            if (escaped) {
                escaped = false;
            } else if (character === '\\') {
                escaped = true;
            } else if (character === quote) {
                quote = null;
            }
            continue;
        }
        if (character === '/' && next === '/') {
            lineComment = true;
            index += 1;
        } else if (character === '/' && next === '*') {
            blockComment = true;
            index += 1;
        } else if (character === '"' || character === "'" || character === '`') {
            quote = character;
        } else if (character === '{') {
            stack.push(index);
        } else if (character === '}') {
            const start = stack.pop();
            if (start !== undefined) onBrace(start, index);
        }
    }
}

function topLevelProperties(source) {
    const properties = new Map();
    let start = 0;
    let quote = null;
    let escaped = false;
    let depth = 0;

    const addProperty = (part, offset) => {
        const match = part.match(/^\s*(?:([a-z_$][\w$-]*)|['"]([^'"]+)['"])\s*:/i);
        if (match) properties.set(match[1] ?? match[2], offset + match.index);
    };

    for (let index = 0; index <= source.length; index += 1) {
        const character = source[index];
        if (quote) {
            if (escaped) escaped = false;
            else if (character === '\\') escaped = true;
            else if (character === quote) quote = null;
            continue;
        }
        if (character === '"' || character === "'" || character === '`') {
            quote = character;
        } else if (character === '{' || character === '[' || character === '(') {
            depth += 1;
        } else if (character === '}' || character === ']' || character === ')') {
            depth -= 1;
        } else if ((character === ',' || index === source.length) && depth === 0) {
            addProperty(source.slice(start, index), start);
            start = index + 1;
        }
    }
    return properties;
}

function tabRanges(text) {
    const ranges = [];
    const source = blankCodeLiterals(text);
    const assignment = /\b(?:const|let|var)\s+([a-z_$][\w$]*)\s*=/gi;
    let match;
    while ((match = assignment.exec(source)) !== null) {
        if (!match[1].toLowerCase().endsWith('tabs')) continue;
        ranges.push([match.index, expressionEnd(source, assignment.lastIndex, ';')]);
    }

    const property = /\btabs\s*:/gi;
    while ((match = property.exec(source)) !== null) {
        ranges.push([match.index, expressionEnd(source, property.lastIndex, ',;}')]);
    }
    return ranges;
}

function expressionEnd(source, start, stoppers) {
    const depths = { '(': 0, '[': 0, '{': 0 };
    const closing = { ')': '(', ']': '[', '}': '{' };
    for (let index = start; index < source.length; index += 1) {
        const character = source[index];
        const atTopLevel = Object.values(depths).every((depth) => depth === 0);
        if (atTopLevel && stoppers.includes(character)) return index;
        if (Object.hasOwn(depths, character)) depths[character] += 1;
        else if (closing[character] && depths[closing[character]] > 0) {
            depths[closing[character]] -= 1;
        }
    }
    return source.length;
}

function inRanges(offset, ranges) {
    return ranges.some(([start, end]) => offset >= start && offset <= end);
}

function findMissingIcons(entry) {
    if (!/\.(?:js|jsx|mjs)$/.test(entry.path)) return [];
    const findings = [];
    const ranges = tabRanges(entry.text);
    const dataMenu = entry.path === DATA_MENU_PATH;

    scanCode(entry.text, (start, end) => {
        const properties = topLevelProperties(entry.text.slice(start + 1, end));
        const isDataItem = dataMenu && properties.has('label') && properties.has('path');
        const isTabItem = inRanges(start, ranges)
            && properties.has('label')
            && ['key', 'id', 'value'].some((property) => properties.has(property));
        if ((!isDataItem && !isTabItem) || properties.has('icon')) return;

        const identityProperty = ['path', 'key', 'id', 'value', 'label']
            .find((property) => properties.has(property));
        const objectSource = entry.text.slice(start + 1, end);
        const identityPattern = new RegExp(`${identityProperty}\\s*:\\s*(['"])(.*?)\\1`, 's');
        const identity = objectSource.match(identityPattern)?.[2] ?? identityProperty;
        findings.push({
            kind: 'missing-icons',
            path: entry.path,
            line: lineNumber(entry.text, start),
            entry: identity,
            list: isDataItem ? 'data-menu' : 'tabs',
        });
    });
    return findings;
}

function findRawTables(entry) {
    if (!entry.path.endsWith('.jsx') || entry.path === DATA_TABLE_PATH) return [];
    const findings = [];
    const source = blankCodeLiterals(entry.text);
    const pattern = /<table\b/gi;
    let match;
    while ((match = pattern.exec(source)) !== null) {
        findings.push({
            kind: 'raw-tables',
            path: entry.path,
            line: lineNumber(entry.text, match.index),
        });
    }
    return findings;
}

export function findStyleFindings(entries) {
    return sorted(entries.flatMap((entry) => [
        ...findCssFindings(entry),
        ...findRawTables(entry),
        ...findMissingIcons(entry),
    ]));
}

function fingerprint(finding) {
    const { line, ruling, ...stable } = finding;
    return JSON.stringify(Object.fromEntries(Object.entries(stable).sort()));
}

export function compareAllowlist(findings, allowlist) {
    const allowanceCounts = new Map();
    for (const allowed of allowlist.findings ?? []) {
        const key = fingerprint(allowed);
        allowanceCounts.set(key, (allowanceCounts.get(key) ?? 0) + 1);
    }

    const unexpected = [];
    for (const finding of findings) {
        const key = fingerprint(finding);
        const remaining = allowanceCounts.get(key) ?? 0;
        if (remaining > 0) allowanceCounts.set(key, remaining - 1);
        else unexpected.push(finding);
    }
    return unexpected;
}

export function runStyleLint({
    root = process.cwd(),
    allowlistPath = path.join(root, 'web/tools/style-lint-allow.json'),
} = {}) {
    const entries = readSourceEntries(path.join(root, 'web/src'));
    const findings = findStyleFindings(entries);
    const allowlist = JSON.parse(fs.readFileSync(allowlistPath, 'utf8'));
    return {
        allowlist,
        findings,
        unexpected: compareAllowlist(findings, allowlist),
    };
}

function formatFinding(finding) {
    const detail = finding.selector ?? finding.entry ?? finding.property ?? '';
    return `${finding.path}:${finding.line} ${finding.kind}${detail ? ` (${detail})` : ''}`;
}

const isMain = process.argv[1]
    && path.resolve(process.argv[1]) === fileURLToPath(import.meta.url);
if (isMain) {
    const report = runStyleLint();
    if (report.unexpected.length > 0) {
        console.error(`style lint found ${report.unexpected.length} unexpected finding(s):`);
        for (const finding of report.unexpected) console.error(formatFinding(finding));
        process.exitCode = 1;
    } else {
        console.log(`style lint passed: ${report.findings.length} allowed finding(s), 0 unexpected`);
    }
}
