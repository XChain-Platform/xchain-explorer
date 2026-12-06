/*********************************************************************
 *
 * Copyright © 2025–2026 Dankest, LLC
 * Based on XChain Platform by Dankest, LLC – https://dankest.llc
 *
 * SPDX-License-Identifier: AGPL-3.0-or-later
 *
 * This file is part of XChain Platform. Licensed under the GNU Affero
 * General Public License v3.0 or later; see LICENSE.md. A commercial
 * license (without AGPL source-disclosure terms) is available -
 * contact legal@dankest.llc.
 *
 ********************************************************************/

'use strict';

const fs = require('fs');
const path = require('path');
const { expect } = require('chai');

const ADDRESS_PAGE = path.resolve(__dirname, '../../../../../src/content/html/address.html');

describe('address page chain values use text sinks', function () {
    it('does not interpret the stored address or address type as markup', function () {
        const source = fs.readFileSync(ADDRESS_PAGE, 'utf8');
        expect(source).to.match(/\$\('#address'\)\.text\(o\.address\);/);
        expect(source).to.match(/\$\('#address-type'\)\.text\(na\(o\.type\)\);/);
        expect(source).to.not.match(/\$\('#address'\)\.html\(o\.address\)/);
        expect(source).to.not.match(/\$\('#address-type'\)\.html\(na\(o\.type\)\)/);
    });
});
