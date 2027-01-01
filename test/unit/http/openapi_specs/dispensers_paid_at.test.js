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
 **********************************************************************
 *
 ********************************************************************/

'use strict';

const { expect } = require('chai');
const spec = require('../../../../docs/openapi.json');
const { PAID_AT_PARAMETERS, ROUTE } = require('../../../../docs/openapi.dispensers_paid_at.js');

const names = (path) => spec.paths[path].get.parameters.map((one) => one.name || one.$ref.split('/').pop());

describe('dispensers paid at an address in the OpenAPI document', function(){
    it('declares the accepted read with its one required parameter', function(){
        const { get } = spec.paths['/{COIN}/api/dispensers/accepted'];
        expect(ROUTE[0]).to.equal('/{COIN}/api/dispensers/accepted');
        expect(get.parameters.find((one) => one.name === 'address')).to.include({ in: 'query', required: true });
        for(const absent of ['page', 'limit', 'open']) expect(names(ROUTE[0])).to.not.include(absent);
        expect(JSON.stringify(get.responses['200'])).to.include('DispensersAcceptedResponse');
        expect(spec.components.schemas.DispensersAcceptedResponse.required).to.deep.equal(['data', 'total', 'sells']);
    });

    it('declares the new parameters on the bare list only', function(){
        const added = PAID_AT_PARAMETERS.map((one) => one.name);
        expect(added).to.deep.equal(['address', 'accepts', 'sells', 'order']);
        expect(names('/{COIN}/api/dispensers')).to.include.members([...added, 'open', 'page', 'limit']);
        for(const name of added) expect(names('/{COIN}/api/dispensers/{QUERY}/{TYPE}')).to.not.include(name);
    });
});
