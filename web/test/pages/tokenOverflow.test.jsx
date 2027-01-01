// Copyright © 2025-2026 Dankest, LLC
// SPDX-License-Identifier: AGPL-3.0-or-later

import { readFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { cleanup, render } from '@testing-library/react';
import { afterEach, describe, expect, it } from 'vitest';
import { DetailsTab } from '../../src/pages/token/DetailsTab.jsx';
import { TokenHeader } from '../../src/pages/token/TokenHeader.jsx';
import { Stage } from '../../src/pages/token/Stage.jsx';

afterEach(cleanup);

const css = (name) => readFileSync(join(dirname(fileURLToPath(import.meta.url)), `../../src/pages/token/${name}.module.css`), 'utf8');

describe('token text containment', () => {
    it.each(['x'.repeat(200), 'ش'.repeat(200)])('cuts names while keeping every header number uncut', (name) => {
        const token = {
            info: { coin: 'TBTC', tick: name, decimals: 0 },
            supply: { current: '9'.repeat(200), max: '8'.repeat(200) },
            market: { price: '123456789.12345678', floor: '123456.12345678' },
        };
        const view = render(<TokenHeader token={token} tis={{ name: 'Name ' + name }}
            network={{ coin: { price: { usd: '100000' } } }}
            market={{ tick1: name, tick1_24hr_volume: '12345678901234567890' }} />);
        for (const label of ['Current supply', 'Max supply', 'Market cap', 'Price', 'Floor', '24h volume']) {
            const dd = view.getByText(label, { selector: 'dt' }).nextElementSibling;
            expect(dd.textContent).toMatch(/\d/u);
            expect(dd.querySelector('[class*="ellipsis"], [tabindex]')).toBeNull();
        }
        expect(view.getByTitle('Name ' + name).textContent).toBe('Name ' + name);
        expect(view.getByTitle(name).textContent).toBe(name);
    });

    it('keeps numeric Details values outside ellipsis', () => {
        const view = render(<DetailsTab token={{
            info: { tick: 'XCHAIN', tick_id: 12345, decimals: 8, bridged: 1 },
            mints: { max: '99999999999999999999', address_max: '88888888888888888888', start_block: 100, stop_block: 999999 },
        }} />);
        for (const label of ['Tick ID', 'Decimals', 'Max mint', 'Max mint per address', 'Mint start block', 'Mint stop block', 'Bridged']) {
            const dd = view.getByText(label, { selector: 'dt' }).nextElementSibling;
            expect(dd.textContent).toMatch(/\d/u);
            expect(dd.querySelector('[class*="ellipsis"], [tabindex]')).toBeNull();
        }
    });

    it('keeps the Details description whole, including its line breaks', () => {
        const tick = 'x'.repeat(200);
        const description = 'Before ' + tick + '\nAfter';
        const view = render(<DetailsTab token={{ info: { tick, description } }} />);
        expect(view.getByTitle(tick).textContent).toBe(tick);
        const paragraph = view.getByText('Description', { selector: 'dt' }).nextElementSibling.firstElementChild;
        expect(paragraph.textContent).toBe(description);
        expect(paragraph.className).toContain('description');
        expect(paragraph.className).not.toContain('ellipsis');
        expect(css('token')).toMatch(/\.description\s*\{[^}]*white-space:\s*pre-wrap;[^}]*overflow-wrap:\s*anywhere;/u);
    });

    it('cuts Stage file headings and thumbnail captions', () => {
        const title = 'x'.repeat(200);
        const view = render(<Stage media="never" tis={{ files: [
            { title, name: 'index.html', type: 'text/html', data: 'https://example.com/index.html' },
        ], images: [
            { title: 'Poster ' + title, name: 'poster.png', type: 'image/png', data: 'https://example.com/poster.png' },
            { title: 'Extra ' + title, name: 'extra.png', type: 'image/png', data: 'https://example.com/extra.png' },
        ] }} />);
        expect(view.getByTitle(title).className).toContain('ellipsis');
        expect(view.getAllByTitle('Extra ' + title).every((element) => element.className.includes('ellipsis'))).toBe(true);
    });

    it('bounds intrinsic sizing and preserves prose wrapping in both directions', () => {
        expect(css('token')).toMatch(/\.page\s*\{[^}]*grid-template-columns:\s*minmax\(0, 1fr\);[^}]*min-inline-size:\s*0;/u);
        expect(css('publishedInfo')).toMatch(/\.p-description\s*\{[^}]*overflow-wrap:\s*anywhere;/u);
        expect(css('publishedInfo')).toMatch(/\.plainDescription\s*\{[^}]*white-space:\s*pre-wrap;/u);
        expect(css('publishedInfo')).toMatch(/\.p-categories > \*\s*\{[^}]*min-inline-size:\s*0;[^}]*max-inline-size:\s*100%;/u);
        expect(css('publishedInfo')).toMatch(/\.p-files li\s*\{[^}]*grid-template-columns:\s*minmax\(0, 1fr\);/u);
        expect(css('stage')).toMatch(/\.p-thumbs\s*\{[^}]*flex-wrap:\s*wrap;/u);
    });

    it('does not inherit emergency word breaks into phone table heads', () => {
        const pageRules = [...css('token').matchAll(/\.page\s*\{([^}]*)\}/gu)];
        expect(pageRules.length).toBeGreaterThan(0);
        for (const [, declarations] of pageRules) {
            expect(declarations).not.toMatch(/overflow-wrap:\s*(anywhere|break-word)/u);
            expect(declarations).not.toMatch(/word-break:\s*break-all/u);
        }
        expect(css('publishedInfo')).toMatch(/\.p-description\s*\{[^}]*overflow-wrap:\s*anywhere;/u);
    });
});
