/*********************************************************************
 *
 * Copyright © 2025–2027 Dankest, LLC
 * Based on XChain Platform by Dankest, LLC – https://dankest.llc
 *
 * SPDX-License-Identifier: AGPL-3.0-or-later
 *
 * This file is part of XChain Platform. Licensed under the GNU Affero
 * General Public License v3.0 or later; see LICENSE.md. A commercial
 * license (without AGPL source-disclosure terms) is available -
 * contact legal@dankest.llc.
 *
 **********************************************************************
 *
 * XChain Explorer - link card pictures: checking a stranger's picture
 *
 * Link card pictures: text that strangers wrote, and the room it gets.
 *
 ********************************************************************/

'use strict';

const assert = require('assert');
const { Resvg } = require('@resvg/resvg-wasm');
const { ready, shapedWidth } = require('../../../../src/share/draw/engine');
const { font } = require('../../../../src/share/draw/fonts');
const { layOut, chainLabel } = require('../../../../src/share/draw/look');
const { breakLines, canBeDrawn, clean, measure, oneLine, total } = require('../../../../src/share/draw/text');

const style = { font: 'medium', size: 42 };
const said = (parts) => parts.map((part) => part.text).join('');
const marks = { logo: 'data:image/png;base64,AA==', chain: null };
const picture = { href: 'data:image/png;base64,AA==', glow: 'data:image/png;base64,AA==', width: 560, height: 323, needsPlate: false, shadow: '' };
const base = { kind: 'token', number: '7', coin: 'BTC', network: 'mainnet', chainName: 'Bitcoin', title: 'NAME', description: null, facts: [], status: null };

const WORLD = ['日本語のテキスト', 'שלום עולם', 'مرحبا بالعالم', 'สวัสดีครับ', 'नमस्ते दुनिया', '한국어', '🎉🚀', '👩‍👩‍👧', '🇩🇪', '☃ ♞', 'Привет Ωμέγα', 'Tiếng Việt'];
const HOSTILE = [
    '"><image href="http://127.0.0.1:9/x">', '</text></svg><script>1</script>', '<![CDATA[x]]>&amp;&#60;', 'W'.repeat(600), 'i'.repeat(600), '.'.repeat(300), '-_.'.repeat(99),
    'A'.repeat(20) + '.' + 'B'.repeat(200), `a${'\u0300'.repeat(400)}b`, '\u202Egnp.exe', '\u0000\u0001\uFFFE\uFFFF\uD800x\uDC00', '漢'.repeat(400), 'ﷺ'.repeat(80), '𒐫'.repeat(50), '👩‍👩‍👧'.repeat(80), 'म्'.repeat(200), 'x '.repeat(300), ' \n\t ', 'ا'.repeat(300),
];

// Draws every text of a card alone and returns its real place.
function places(svg, fonts) {
    return (svg.match(/<text[\s\S]*?<\/text>/g) || []).map((text) => {
        const drawing = new Resvg(`<svg xmlns="http://www.w3.org/2000/svg" width="1200" height="630">${text}</svg>`, { font: { loadSystemFonts: false, fontBuffers: [...fonts].map((key) => font(key).bytes) } });
        const box = drawing.getBBox();
        const place = box && { left: box.x, top: box.y, right: box.x + box.width, bottom: box.y + box.height, text };
        drawing.free();
        return place || { text, empty: true };
    });
}

describe('share/draw/text and look', () => {
    before(() => ready);

    it('removes what could hide or turn a name, and keeps what belongs to a script', () => {
        assert.strictEqual(clean('a\u202Eb\u200Bc\u0000d\uFEFFe'), 'abcde');
        assert.strictEqual(clean('  one\n\n two\tthree '), 'one two three');
        assert.strictEqual(clean('\uD800x\uDC00'), 'x');
        assert.strictEqual(clean(`e${'\u0323'.repeat(50)}`).length <= 3, true);
        assert.strictEqual(clean('👩‍👩‍👧'), '👩‍👩‍👧');
        assert.strictEqual(clean(null), '');
        assert.ok(clean('x'.repeat(1e6)).length <= 600);
    });

    it('draws other alphabets and emoji with a font that has them', () => {
        for (const text of WORLD) assert.ok(measure(clean(text), style).every((part) => !part.missing), text);
    });

    it('puts dots where no font has the character, and never an empty box', () => {
        assert.strictEqual(said(measure('a ᚠᚢᚦ b', style)), 'a … b');
        assert.strictEqual(canBeDrawn('ᚠᚢᚦ', 'medium'), false);
        const { svg } = layOut({ ...base, title: 'ᚠᚢᚦ', description: '𒐫𒐫' }, null, marks);
        assert.ok(svg.includes('>Token 7<'));
        assert.strictEqual((svg.match(/<text/g) || []).length, 2);
    });

    it('shortens with dots and wraps the description to two lines', () => {
        assert.strictEqual(said(oneLine('short', style, 500)), 'short');
        const cut = oneLine('a very long line that can not fit in here', style, 300);
        assert.ok(said(cut).endsWith('…') && total(cut) <= 300);
        const { lines } = breakLines('word '.repeat(80).trim(), style, { width: 400, lines: 2, force: true });
        assert.strictEqual(lines.length, 2);
        assert.ok(said(lines[1]).endsWith('word…'));
    });

    it('breaks a long name after a dot', () => {
        const { lines, whole } = breakLines('HASHWALL.MANIFESTO', { font: 'extrabold', size: 86, spacing: -0.025 }, { width: 540, lines: 3, names: true });
        assert.deepStrictEqual(lines.map(said), ['HASHWALL.', 'MANIFESTO']);
        assert.strictEqual(whole, true);
    });
});

describe('share/draw/text and look', () => {
    before(() => ready);

    it('never counts a text narrower than it is drawn', () => {
        for (const text of [...WORLD, 'XCHAINISHERE', 'AVAVAV To. Ty', '77,444,000']) {
            const line = measure(clean(text), { font: 'medium', size: 1 });
            let run = '';
            let counted = 0;
            line.forEach((part, i) => {
                run += part.text;
                counted += part.width;
                if (line[i + 1] && line[i + 1].font === part.font) return;
                assert.ok(shapedWidth(part.font, run) <= counted + 0.08, `${run}: ${shapedWidth(part.font, run)} > ${counted}`);
                run = '';
                counted = 0;
            });
        }
    });

    it('keeps every text inside its column and the card, with and without a picture', function () {
        this.timeout(60000);
        for (const text of [...HOSTILE, ...WORLD, WORLD.join(' ')]) {
            for (const [place, edge] of [[null, 1164], [picture, 604]]) {
                const card = { ...base, title: text, description: text, status: text, chainName: text, facts: [{ label: text, value: text, lock: false }, { label: 'B', value: '999,999,999,999' }] };
                const { svg, fonts } = layOut(card, place, marks);
                for (const found of places(svg, fonts)) {
                    assert.ok(!found.empty, `nothing was drawn for ${found.text.slice(0, 200)}`);
                    assert.ok(found.left >= 40 && found.right <= edge && found.top >= 0 && found.bottom <= 630, `${text.slice(0, 40)}: ${JSON.stringify(found).slice(0, 300)}`);
                }
            }
        }
    });

    it('draws markup in a name as text and adds no element and no address', () => {
        const plain = layOut({ ...base, title: 'x', description: 'x', status: 'x', facts: [{ label: 'x', value: 'x' }] }, null, marks).svg;
        for (const text of HOSTILE.slice(0, 3)) {
            const { svg } = layOut({ ...base, title: text, description: text, status: text, facts: [{ label: text, value: text }] }, null, marks);
            const names = (s) => [...new Set(s.match(/<\/?[a-zA-Z!?][^\s>/]*/g))].sort();
            assert.deepStrictEqual(names(svg), names(plain));
            assert.ok([...svg.matchAll(/href="([^"]*)"/g)].every(([, address]) => address.startsWith('data:image/png;base64,')));
        }
        const { svg } = layOut({ ...base, title: '"><image href="x">' }, null, marks);
        assert.ok(svg.includes('&#34;&#62;&#60;image') && svg.includes('href=&#34;x&#34;&#62;'));
    });
});

describe('share/draw/text and look', () => {
    before(() => ready);

    it('gives each script a text of its own, so a mixed line never vanishes', () => {
        const { svg, fonts } = layOut({ ...base, description: 'abc مرحبا 日本 🎉' }, null, marks);
        const found = places(svg, fonts).slice(2);
        assert.deepStrictEqual(found.map(({ text }) => text.match(/font-family="([^"]*)"/)[1]), ['Inter Display', 'Noto Sans Arabic', 'Droid Sans Fallback', 'Noto Emoji']);
        found.forEach((one, i) => assert.ok(!one.empty && (i === 0 || one.left >= found[i - 1].right - 1), one.text));
    });

    it('names a test network and stays silent about mainnet', () => {
        assert.strictEqual(chainLabel({ chainName: 'Bitcoin', network: 'mainnet' }), 'Bitcoin');
        assert.strictEqual(chainLabel({ chainName: 'Dogecoin', network: 'testnet' }), 'Dogecoin Testnet');
        assert.strictEqual(chainLabel({ chainName: 'Bitcoin Regtest', network: 'regtest' }), 'Bitcoin Regtest');
    });

    it('leaves the last facts out first when they do not fit', () => {
        const facts = [{ label: 'Supply', value: '999,999,999,999' }, { label: 'Max supply', value: '888,888,888,888' }];
        const { svg } = layOut({ ...base, facts }, picture, marks);
        assert.ok(svg.includes('999,999,999,999') && !svg.includes('888,888'));
    });
});
