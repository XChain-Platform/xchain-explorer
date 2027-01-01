// Copyright © 2025-2026 Dankest, LLC
// SPDX-License-Identifier: AGPL-3.0-or-later

import { afterEach, describe, expect, it, vi } from 'vitest';
import { legacyJsonToTis, stripHtml } from '../../src/tis/legacyTis.js';

const CASES = [
    ['every spelling of a break', 'a<br>b<br/>c<BR />d<br\n/>e<Br class="x">f</br>g', 'a\nb\nc\nd\ne\nf\ng'],
    ['a bracket inside an attribute', 'a<br title="1>2">b', 'a\nb'],
    ['one empty line', 'a<br><br>b', 'a\n\nb'],
    ['at most one empty line', 'a<br><br><br><br>b', 'a\n\nb'],
    ['lines that hold only spaces', 'a<br>  <br>\t<br> \n b', 'a\n\n b'],
    ['breaks alone', '<br><br><br><br>', ''],
    ['breaks at both ends', '<br> a<br>', 'a'],
    ['newlines of the text', 'a\nb\r\nc\rd\n\n\n\ne', 'a\nb\nc\nd\n\ne'],
    ['the end of a paragraph, a box and a list entry', '<p>a</p><div class="x">b</div><ul><li>c</li><LI>d</LI ></ul>e', 'a\nb\nc\nd\ne'],
    ['the end of every heading', [1, 2, 3, 4, 5, 6].map((n) => `<h${n}>${n}</h${n}>`).join(''), '1\n2\n3\n4\n5\n6'],
    ['other markup without a break', '<b>a</b><span>b</span><pre>c</pre><brx>d</brx><hr>e', 'abcde'],
    ['an image with a handler', 'a<br><img src=x onerror="alert(1)">b', 'a\nb'],
];

afterEach(() => vi.unstubAllGlobals());

describe.each(['the browser parser', 'the fallback'])('line breaks of a description with %s', (path) => {
    it.each(CASES)('keeps %s', (_name, html, text) => {
        if (path === 'the fallback') vi.stubGlobal('DOMParser', undefined);
        expect(stripHtml(html)).toBe(text);
    });

    it('leaves no tag of a script', () => {
        if (path === 'the fallback') vi.stubGlobal('DOMParser', undefined);
        expect(stripHtml('a<br><script>alert(1)</script>b')).toBe('a\nalert(1)b');
    });

    it('stays quick with a long run of broken tags and empty lines', () => {
        if (path === 'the fallback') vi.stubGlobal('DOMParser', undefined);
        const started = performance.now();
        stripHtml(`${'<br "'.repeat(20_000)}${'\n \n'.repeat(20_000)}`);
        expect(performance.now() - started).toBeLessThan(2000);
    });
});

it('decodes entities and keeps the lines of a linked file', () => {
    expect(legacyJsonToTis({
        asset: 'X', description: 'We don&#x27;t ask.<br>1. Real<br><br><br>&lt;br&gt; stays text',
    }).description).toBe("We don't ask.\n1. Real\n\n<br> stays text");
});
