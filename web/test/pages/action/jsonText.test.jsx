// Copyright © 2025-2026 Dankest, LLC
// SPDX-License-Identifier: AGPL-3.0-or-later

import { cleanup, render, waitFor } from '@testing-library/react';
import { readFileSync, readdirSync } from 'node:fs';
import { resolve } from 'node:path';
import { TextDecoder, TextEncoder } from 'node:util';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { FileContent } from '../../../src/pages/action/FileContent.jsx';
import { JsonText } from '../../../src/pages/action/JsonText.jsx';
import { TEXT_LIMIT } from '../../../src/pages/action/fileContent.js';
import { JSON_LIMIT, directionTurns, jsonLines, jsonTokens, markedPieces } from '../../../src/pages/action/jsonLines.js';

const action = { action: 'FILE', action_format: 0, action_index: 773, status: 'valid', type: 'text/plain', name: 'note.txt' };
const client = { url: (_name, { COIN, INDEX }) => `/${COIN}/api/file/${INDEX}/raw` };

afterEach(() => { cleanup(); vi.unstubAllGlobals(); });
beforeEach(() => {
    vi.stubGlobal('TextEncoder', TextEncoder);
    vi.stubGlobal('TextDecoder', TextDecoder);
});

// The tokens read by a second method, so the reader is not its own judge.
const expectedTokens = (text) => text.match(/"(?:[^"\\]|\\.)*"|[{}[\]:,]|[^\s{}[\]:,"]+/gu);
const shown = (text) => render(<JsonText lines={jsonLines(text)} />).container.querySelector('pre');

async function shownFile(text, fields = {}) {
    const view = render(<FileContent action={{ ...action, ...fields }} coin="TBTC" client={client}
        fetchFile={async () => new Response(text)} />);
    await waitFor(() => expect(view.container.querySelector('pre')).not.toBeNull());
    return view.container.querySelector('pre');
}

function random(seed) {
    let state = seed;
    return (size) => {
        state = (Math.imul(state, 1664525) + 1013904223) >>> 0;
        return Math.floor((state / 2 ** 32) * size);
    };
}

// Writes JSON as raw text, with everything a parse and a second writing would change.
function randomJson(next, depth = 0) {
    const pick = (list) => list[next(list.length)];
    const space = () => pick(['', '', ' ', '\n', '\r\n', '\t  ']);
    const string = () => `"${Array.from({ length: next(6) }, () => pick([
        'a', '1', ' ', ',', ':', '{', ']', '\\"', '\\\\', '\\/', '\\n', '\\u0041', '\\ud83d', '\u05d0', '\u202e', '\u200b', '\u2029', '😀', '__proto__',
    ])).join('')}"`;
    const scalar = () => pick([string, () => pick([
        '1.0', '-0', '1E5', '1e+400', '12345678901234567890', '0.10', 'true', 'false', 'null',
    ])])();
    if (depth > 0 && (depth > 5 || next(2))) return scalar();
    const item = () => space() + randomJson(next, depth + 1) + space();
    const count = next(5);
    return pick([
        () => `{${Array.from({ length: count }, () => `${space()}${pick([string, () => '"2"', () => '"1"', () => '"a"'])()}${space()}:${item()}`).join(',')}${count ? '' : space()}}`,
        () => `[${Array.from({ length: count }, item).join(',')}${count ? '' : space()}]`,
    ])();
}

describe('the lines of a JSON file', () => {
    it('gives every name and value one line with four spaces per level', () => {
        const pre = shown('{"asset":"A","images":[{"type":"large","n":1}],"none":{},"list":[ ],"ok":true}');
        expect(pre.textContent).toBe([
            '{', '    "asset": "A",', '    "images": [', '        {', '            "type": "large",', '            "n": 1',
            '        }', '    ],', '    "none": {},', '    "list": [],', '    "ok": true', '}',
        ].join('\n'));
        const kinds = (name) => [...pre.querySelectorAll(`[class*="${name}"]`)].map((part) => part.textContent);
        expect(kinds('name')).toEqual(['"asset"', '"images"', '"type"', '"n"', '"none"', '"list"', '"ok"']);
        expect(kinds('string')).toEqual(['"A"', '"large"']);
        expect(kinds('number')).toEqual(['1']);
        expect(kinds('word')).toEqual(['true']);
    });

    it('keeps long numbers, decimals, escapes, doubled names and their order as written', () => {
        const text = '{"b":12345678901234567890,"2":1.0,"1":1E5,"b":"\\u0041\\/","__proto__":-0}';
        expect(shown(text).textContent.replace(/\n */g, '').replace(/": /g, '":')).toBe(text);
    });

    it('changes nothing but the space between the parts of 400 random documents', () => {
        const next = random(773);
        for (let count = 0; count < 400; count += 1) {
            const text = ` ${randomJson(next)}\n`;
            expect([...jsonTokens(text)]).toEqual(expectedTokens(text));
            const lines = jsonLines(text);
            const laidOut = lines.map(({ depth, parts }) => ' '.repeat(depth * 4) + parts.flatMap(({ pieces }) => (
                pieces.map((piece) => piece.text ?? piece))).join('')).join('\n');
            expect(expectedTokens(laidOut)).toEqual(expectedTokens(text));
            expect(JSON.parse(laidOut)).toEqual(JSON.parse(text));
            if (count % 20 === 0) {
                expect(shown(text).textContent).toBe(laidOut);
                cleanup();
            }
        }
    });

    it.each([
        'plain text', '', '12', '"text"', 'null', '{"a":1', '{"a":1,}', "{'a':1}", '[1] x', '[01]', '{}{}', '\ufeff{"a":1}', '\u00a0[1]', '[NaN]',
    ])('leaves %j as it is', (text) => {
        expect(jsonLines(text)).toBeNull();
    });
});

describe('hidden characters', () => {
    it('names each one and keeps it in the text', () => {
        const text = '{"a\u200b":"\u202etxt\u2069","a":"b\u00a0c\u2029"}';
        const pre = shown(text);
        expect([...pre.querySelectorAll('[data-code]')].map((mark) => [mark.dataset.code, mark.textContent])).toEqual([
            ['U+200B', '\u200b'], ['U+202E', '\u202e'], ['U+2069', '\u2069'], ['U+00A0', '\u00a0'], ['U+2029', '\u2029'],
        ]);
        expect(JSON.parse(pre.textContent)).toEqual(JSON.parse(text));
    });

    it('leaves emoji whole and marks the same characters elsewhere', () => {
        for (const emoji of ['👨‍👩‍👧', '❤️', '❤️‍🔥', '👍🏽', '1️⃣', '🇸🇪']) expect(markedPieces(emoji)).toEqual([emoji]);
        expect(markedPieces('a\u200db')).toEqual(['a', { code: 'U+200D', text: '\u200d' }, 'b']);
        expect(markedPieces('1\ufe0f')).toEqual(['1', { code: 'U+FE0F', text: '\ufe0f' }]);
        expect(markedPieces('❤\ufe0f\ufe0f')).toHaveLength(2);
    });

    it('shows markup and addresses only as text', () => {
        const pre = shown('{"<img src=x onerror=alert(1)>":"<a href=\\"https://a.example\\">https://a.example</a>"}');
        expect(pre.querySelector('img, a, script')).toBeNull();
        expect(pre.textContent).toContain('https://a.example</a>');
    });
});

describe('limits of the JSON view', () => {
    const zeros = (count) => `[${Array(count).fill('0').join(',')}]`;

    it('lays out up to the limit and no further', () => {
        expect(jsonLines(zeros(JSON_LIMIT.elements - 2))).toHaveLength(JSON_LIMIT.elements);
        expect(jsonLines(zeros(JSON_LIMIT.elements - 1))).toBeNull();
        const nested = (depth) => '['.repeat(depth + 1) + ']'.repeat(depth + 1);
        expect(jsonLines(nested(JSON_LIMIT.depth))).not.toBeNull();
        expect(jsonLines(nested(JSON_LIMIT.depth + 1))).toBeNull();
        expect(jsonLines(`["${'\u200b'.repeat(JSON_LIMIT.elements)}"]`)).toBeNull();
    });

    it('survives 256 KB of the deepest nesting and of the smallest parts', () => {
        expect(jsonLines('['.repeat(TEXT_LIMIT / 2) + ']'.repeat(TEXT_LIMIT / 2))).toBeNull();
        expect(jsonLines('['.repeat(TEXT_LIMIT))).toBeNull();
        expect(jsonLines(zeros(TEXT_LIMIT / 2 - 1))).toBeNull();
        expect(jsonLines(`["${'\\\\'.repeat(TEXT_LIMIT / 2 - 2)}"]`)).toHaveLength(3);
    });

    it('leaves one long value of two writing directions to the plain text', () => {
        expect(jsonLines(`["${'\u05d0 '.repeat(3000)}"]`)).toBeNull();
        expect(jsonLines(`["${'\u05d0 '.repeat(2000)}"]`)).toHaveLength(3);
        expect(jsonLines(`["${'a'.repeat(9000)}"]`)).toHaveLength(3);
    });
});

describe('changes of the writing direction', () => {
    it.each([
        ['abc 123 (1)', 0], ['\u05d0\u05d1 \u05d2, \u05d3', 1], ['\u05d0 abc1 2', 2], ['abc \u05d0 abc', 2],
        ['\u05d01\u05d01', 5], ['a\u0663a\u0663', 4], ['a\u05bea\u061f', 3], ['\u05d0 1 1', 5], ['(\u05d0)(\u05d0)', 4],
    ])('of %j are %i', (text, turns) => {
        expect(directionTurns(text)).toBe(turns);
    });

    it('are limited in one value and in the whole file', () => {
        const value = (turns) => `"${'a\u05d0'.repeat(turns / 2)}a"`;
        expect(jsonLines(`[${value(JSON_LIMIT.turns)}]`)).toHaveLength(3);
        expect(jsonLines(`[${value(JSON_LIMIT.turns + 2)}]`)).toBeNull();
        for (const unit of ['a\u05be', 'a\u061f', '\u05d0 1 ', '(\u05d0)', '\u05d0\u24b6']) {
            expect(jsonLines(`["${unit.repeat(900)}"]`)).toBeNull();
        }
        expect(jsonLines(`[${Array(40).fill(value(200)).join(',')}]`)).toHaveLength(42);
        expect(jsonLines(`[${Array(50).fill(value(200)).join(',')}]`)).toBeNull();
    });
});

describe('a JSON file on its page', () => {
    it.each(['application/json', 'text/plain', 'image/svg+xml', 'application/octet-stream'])('is laid out when uploaded as %s', async (type) => {
        const pre = await shownFile('{"a":[1]}', { type });
        expect(pre.textContent).toBe('{\n    "a": [\n        1\n    ]\n}');
        expect(pre.getAttribute('dir')).toBe('ltr');
    });

    it.each(['{"a":1,}', 'a {"b":1}', `[${'0,'.repeat(12000)}0]`])('shows other text as before, case %#', async (text) => {
        const pre = await shownFile(text, { type: 'application/json' });
        expect(pre.textContent).toBe(text);
        expect(pre.getAttribute('dir')).toBe('auto');
    });

    it('shows a file cut at 256 KB as before, even where the cut is valid JSON', async () => {
        const pre = await shownFile(`[1]${' '.repeat(TEXT_LIMIT)}`);
        expect(pre.textContent).toHaveLength(TEXT_LIMIT);
        expect(pre.getAttribute('dir')).toBe('auto');
    });
});

describe('the colors of the JSON view', () => {
    const web = resolve(process.cwd(), 'web');
    const sheet = readFileSync(resolve(web, 'src/pages/action/jsonText.module.css'), 'utf8');
    const pin = JSON.parse(readFileSync(resolve(web, 'wallet-pin.json'), 'utf8')).commit;
    const folder = resolve(web, '.wallet-kit', pin, 'themes');
    const modes = readdirSync(folder).filter((name) => name.endsWith('.json')).flatMap((name) => (
        Object.entries(JSON.parse(readFileSync(resolve(folder, name), 'utf8')).modes)
            .map(([mode, { tokens }]) => [`${name} ${mode}`, tokens])));
    const light = (color) => {
        const [red, green, blue] = [1, 3, 5].map((at) => parseInt(color.slice(at, at + 2), 16) / 255)
            .map((value) => (value <= 0.04045 ? value / 12.92 : ((value + 0.055) / 1.055) ** 2.4));
        return 0.2126 * red + 0.7152 * green + 0.0722 * blue;
    };

    it.each(modes)('differ and read well in %s', (_name, tokens) => {
        const colors = ['name', 'string', 'number', 'word'].map((part) => (
            tokens[sheet.match(new RegExp(`\\.${part} \\{[^}]*?\\bcolor: var\\((--xc-[\\w-]+)\\)`))[1]]));
        expect(new Set(colors).size).toBe(4);
        for (const color of colors) {
            const [high, low] = [light(color), light(tokens['--xc-surface-raised'])].sort((a, b) => b - a);
            expect((high + 0.05) / (low + 0.05)).toBeGreaterThanOrEqual(4.5);
        }
    });
});
