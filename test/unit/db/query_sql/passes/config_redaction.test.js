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

const { expect } = require('chai');
const { applyPostPasses } = require('../../../../../src/db/query_sql/data_post.js');

const config = method => ({ data: { method } });

describe('configs response credential redaction', function () {
    it('redacts secret rows and preserves public rows', async function () {
        const rows = [
            { param_name: 'pass', param_value: 'coin-rpc-secret' },
            { param_name: 'db_password', param_value: 'database-secret' },
            { param_name: 'api_key', param_value: 'service-secret' },
            { param_name: 'user', param_value: 'reader' },
            { param_name: 'db_host', param_value: '127.0.0.1' }
        ];

        await applyPostPasses({}, config('getConfigs'), rows);

        expect(rows.map(row => row.param_value)).to.deep.equal([
            '[redacted]', '[redacted]', '[redacted]', 'reader', '127.0.0.1'
        ]);
    });

    it('redacts secrets nested in JSON without rewriting public JSON', async function () {
        const publicJson = '{ "host": "example.invalid", "port": 443 }';
        const rows = [
            { param_name: 'provider', param_value: '{"endpoint":"x","auth":{"token":"secret"}}' },
            { param_name: 'object_map', param_value: '{"__proto__":{"polluted":true},"constructor":{"token":"secret"}}' },
            { param_name: 'public_provider', param_value: publicJson }
        ];

        await applyPostPasses({}, config('getConfigs'), rows);

        expect(JSON.parse(rows[0].param_value)).to.deep.equal({ endpoint: 'x', auth: '[redacted]' });
        const unsafe = JSON.parse(rows[1].param_value);
        expect(unsafe['__proto__']).to.equal('[redacted]');
        expect(unsafe.constructor).to.equal('[redacted]');
        expect(rows[2].param_value).to.equal(publicJson);
    });

    it('fails closed on deep JSON and leaves other methods untouched', async function () {
        let nested = { password: 'secret' };
        for(let depth = 0; depth < 10; depth++) nested = { child: nested };
        const deep = [{ param_name: 'provider', param_value: JSON.stringify(nested) }];
        await applyPostPasses({}, config('getConfigs'), deep);
        expect(deep[0].param_value).to.contain('[truncated]');
        expect(deep[0].param_value).to.not.contain('secret');

        const peers = [{ param_name: 'pass', param_value: 'unchanged' }];
        await applyPostPasses({}, config('getPeers'), peers);
        expect(peers[0].param_value).to.equal('unchanged');
    });
});
