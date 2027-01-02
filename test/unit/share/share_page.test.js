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
 *
 **********************************************************************
 *
 * XChain Explorer - tests for the tags in the built page and the files on disk
 *
 ********************************************************************/

'use strict';

const fs = require('fs');
const os = require('os');
const path = require('path');
const { expect } = require('chai');
const { SharePage } = require('../../../src/share/page.js');
const { FileStore } = require('../../../src/share/store.js');
const { CARD_NAME } = require('../../../src/share/paths.js');

const built = fs.readFileSync(path.join(__dirname, '../../../web/index.html'), 'utf8');
const TAGS = { title: '"><script>alert(1)</script> $& $1', description: "it's <b> & more", alt: 'a "b"', image: 'https://e.example/a.jpg', url: 'https://e.example/BTC/token/%22' };

describe('share: the page with its tags', () => {
    let folder, file;
    beforeEach(() => { folder = fs.mkdtempSync(path.join(os.tmpdir(), 'share-page-')); file = path.join(folder, 'index.html'); });
    afterEach(() => { fs.rmSync(folder, { recursive: true, force: true }); });

    it('replaces the general tags, each once, and leaves the rest of the page alone', async () => {
        fs.writeFileSync(file, built);
        const html = await new SharePage({ indexFile: file, origin: 'https://e.example' }).render(TAGS);
        for(const tag of ['<title', 'property="og:title"', 'property="og:image"', 'property="og:url"', 'name="description"', 'name="twitter:card"'])
            expect(html.split(tag), tag).to.have.length(2);
        expect(html).to.include('content="&quot;&gt;&lt;script&gt;alert(1)&lt;/script&gt; $&amp; $1"');
        expect(html).not.to.include('<script>alert(1)');
        const bare = (text) => text.replace(/^\s*<(?:title|meta [^>]*(?:og:|twitter:|name="description"))[^\n]*\n/gm, '');
        expect(bare(html)).to.equal(bare(built));
    });

    it('reads the file again when the release changes, and has a small page without one', async () => {
        let now = 0;
        const page = new SharePage({ indexFile: file, origin: 'https://e.example' }, { now: () => now });
        expect(await page.render(TAGS)).to.include('<a href="https://e.example/BTC/token/%22">').and.not.include('<script>');
        fs.writeFileSync(file, built.replace('</head>', '<!-- one --></head>'));
        now += 2000;
        expect(await page.render(null)).to.include('<!-- one -->').and.include('XChain Explorer');
        fs.writeFileSync(file, built.replace('</head>', '<!-- second --></head>'));
        now += 2000;
        expect(await page.render(null)).to.include('<!-- second -->');
    });

    it('keeps the folder under its limit, the oldest out first, and finds its files again', async () => {
        const name = (n) => 'BTC-token-' + n + '-0123456789ab.jpg';
        const open = () => new FileStore({ dir: path.join(folder, 'cards'), limit: 250, names: CARD_NAME });
        const store = open();
        await store.put(name(1), Buffer.alloc(100, 1));
        await store.put(name(2), Buffer.alloc(100, 2));
        await store.find(name(1));
        await store.put(name(3), Buffer.alloc(100, 3));
        expect(fs.readdirSync(path.join(folder, 'cards')).sort()).to.deep.equal([name(1), name(3)]);
        expect((await open().find(name(3))).bytes.equals(Buffer.alloc(100, 3))).to.equal(true);
        await store.put('../escape.jpg', Buffer.alloc(1));
        expect(fs.existsSync(path.join(folder, 'escape.jpg'))).to.equal(false);
    });

    it('works without a folder it may write to', async () => {
        fs.writeFileSync(path.join(folder, 'file'), '');
        const store = new FileStore({ dir: path.join(folder, 'file', 'cards'), limit: 250, names: CARD_NAME });
        await store.put('BTC-token-1-0123456789ab.jpg', Buffer.alloc(10));
        expect(await store.find('BTC-token-1-0123456789ab.jpg')).to.equal(null);
    });
});
