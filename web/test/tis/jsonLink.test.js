// Copyright © 2025-2026 Dankest, LLC
// SPDX-License-Identifier: AGPL-3.0-or-later

import { describe, expect, it } from 'vitest';
import { jsonLink } from '../../src/tis/jsonLink.js';

const HASH = `;${'ab'.repeat(32)}`;

describe('jsonLink', () => {
    it.each([
        ['https://example.test/a.json', 'https://example.test/a.json', ''],
        [' HTTPS://example.test/a.JSON?v=2 ', 'https://example.test/a.JSON?v=2', ''],
        [`https://example.test/a.json${HASH}`, 'https://example.test/a.json', HASH],
        ['http://example.test/a.json', 'https://example.test/a.json', ''],
        [`example.test/a.json${HASH}`, 'https://example.test/a.json', HASH],
        ['https://arweave.net/abc', 'https://arweave.net/abc', ''],
    ])('links %s', (description, href, rest) => {
        expect(jsonLink(description)).toEqual({
            href, rest, address: description.trim().split(';')[0],
        });
    });

    it.each([
        null, undefined, 7, '', 'A plain description', 'a.json', 'action:7', `ord:${'a'.repeat(64)}`,
        'javascript:alert(1)//a.json', 'javascript:1/a.json', 'JavaScript://x.test/a.json', 'data:text/html,a.json',
        'ftp://example.test/a.json', 'file:///a.json', 'ipfs://cid/a.json', 'ar:abc/a.json', '//example.test/a.json',
        'blob:https://example.test/a.json', 'https://example.test/a.png', 'https://example.test',
        'http://arweave.net/abc', 'https://example.test/a.json is our site', 'https://[/a.json',
    ])('leaves %s as text', (description) => {
        expect(jsonLink(description)).toBeNull();
    });
});
