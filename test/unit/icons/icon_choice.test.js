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
 * XChain Explorer - one rule for a token's icon, in the icon worker and on both token pages
 *
 * The cases are data, in test/fixtures/icon-choice-cases.json, and each runs in all three places.
 *
 ********************************************************************/

'use strict';

const fs = require('fs');
const path = require('path');
const { pathToFileURL } = require('url');
const { expect } = require('chai');
const { orders, same, never } = require('../../fixtures/icon-choice-cases.json');
const { iconAddresses } = require('../../../src/icons/resolver.js');

const root = path.join(__dirname, '../../..');
const address = (n) => `https://a.example/${n}.png`;

// What the older page shows, by its own functions.
function olderPage(){
    const source = fs.readFileSync(path.join(root, 'src/content/js/xchain/token_content.js'), 'utf8');
    const part = source.slice(source.indexOf('function tokenContent_iconRank'), source.indexOf('// Resolve fallback media'));
    return (images) => {
        let shown;
        new Function('displayTokenIcon', part + ';return tokenContent_displayIcon;')((icon) => { shown = icon; })({ images });
        return shown;
    };
}

describe('the icon of an info file, by one rule in three places', () => {
    const places = { worker: (images) => iconAddresses({ images })[0], 'older page': olderPage() };
    before(async () => {
        const { iconEntry } = await import(pathToFileURL(path.join(root, 'web/src/tis/iconEntry.js')).href);
        places.page = (images) => iconEntry(images)?.data;
    });
    const expectIcon = (images, icon) => {
        for(const [place, choose] of Object.entries(places)) expect(choose(structuredClone(images)), `${place}: ${JSON.stringify(images)}`).to.equal(icon);
    };

    for(const [name, order] of Object.entries(orders)) it(`takes the best of these: ${name}`, () => {
        const entries = order.map((entry, n) => ({ ...entry, data: address(n) }));
        for(let from = 0; from < entries.length; from++){
            const left = entries.slice(from);
            for(const images of [left, [...left].reverse()]) expectIcon([...never, ...images, ...never], address(from));
        }
    });

    for(const [size, others] of Object.entries(same)) it(`reads each of these sizes as ${size || 'no size'}`, () => {
        // Of two that count the same the first one in the list wins, whichever it is.
        for(const other of others){
            const pair = [{ type: 'icon', size, data: address('one') }, { type: 'icon', size: other, data: address('other') }];
            expectIcon(pair, address('one'));
            expectIcon(pair.reverse(), address('other'));
        }
    });
});
