// Copyright © 2025-2026 Dankest, LLC
// SPDX-License-Identifier: AGPL-3.0-or-later

import { cleanup, fireEvent, render, screen, within } from '@testing-library/react';
import { readFileSync } from 'node:fs';
import { dirname, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { ActionPage } from '../../../src/pages/action/ActionPage.jsx';

const file = {
    action: 'FILE', action_format: 0, action_index: 773, block_index: 169159,
    status: 'valid', name: 'file.txt', type: 'text/plain',
};
const client = { read: vi.fn(async () => ({ data: [], total: 0 })) };
const token = (tick) => ({ tick });
const source = (path) => readFileSync(resolve(dirname(fileURLToPath(import.meta.url)), '../../../src', path), 'utf8');

function open(fields = {}) {
    window.history.replaceState(null, '', '/TBTC/action/773');
    return render(<ActionPage coin="TBTC" index="773" client={client}
        data={{ miss: false, action: { ...file, ...fields } }} />);
}

afterEach(() => { cleanup(); vi.clearAllMocks(); });

describe('Linked tokens in the file details box', () => {
    const column = () => screen.getByText(/^Linked Tokens?$/).closest('dl');
    const labels = () => [...column().querySelectorAll('dt')].map(row => row.textContent);

    it('places a singular row below Action index in the right details column', () => {
        open({ linked_tokens: [token('GODJEKAF')] });
        expect(labels()).toEqual(['Action', 'Action index', 'Linked Token']);
        const link = within(column()).getByRole('link', { name: 'GODJEKAF' });
        expect(link.getAttribute('href')).toBe('/TBTC/token/GODJEKAF');
        expect(link.getAttribute('title')).toBe('GODJEKAF');
        expect(link.querySelector('img').getAttribute('alt')).toBe('');
        expect(link.querySelector('img').width).toBe(16);
        expect(link.querySelector('img').height).toBe(16);
    });

    it('keeps three tokens in server order on separate lines under one plural label', () => {
        const ticks = ['GODJEKAF', 'GODJEKAF.COLLECTORS-EDITION-NUMBER-ONE', 'MESSAGE-ME'];
        open({ linked_tokens: ticks.map(token) });
        expect(within(column()).getAllByRole('link').map(link => link.textContent)).toEqual(ticks);
        expect(labels().slice(-3)).toEqual(['Linked Tokens', '', '']);
        expect(screen.queryByText(/More than/)).toBeNull();
        expect(screen.queryByRole('table')).toBeNull();
        expect(screen.getByRole('tabpanel').textContent).not.toContain('Linked');
    });

    it('writes None in muted text exactly as the selected layout', () => {
        open({ linked_tokens: [] });
        const value = screen.getByText('Linked Token').nextElementSibling;
        expect(value.textContent).toBe('None');
        expect(value.querySelector('span').className).toContain('muted');
        expect(value.querySelector('a')).toBeNull();
    });

    it('says there are more than ten tokens on a last muted line', () => {
        open({ linked_tokens: Array.from({ length: 10 }, (_, i) => token(`TOKEN${i}`)), linked_tokens_more: true });
        expect(within(column()).getAllByRole('link')).toHaveLength(10);
        expect(labels().slice(-11)).toEqual(['Linked Tokens', ...Array(10).fill('')]);
        const last = [...column().querySelectorAll('dd')].at(-1);
        expect(last.textContent).toBe('More than 10 tokens');
        expect(last.querySelector('span').className).toContain('muted');
        expect(screen.getByRole('tabpanel').textContent).not.toContain('Linked tokens more');
    });

    it('shows the ticker even when the response carries another name', () => {
        open({ linked_tokens: [{ tick: 'COLLECTION.ITEM', name: 'BITCOIN' }] });
        const link = screen.getByRole('link', { name: 'COLLECTION.ITEM' });
        expect(link.getAttribute('title')).toBe('COLLECTION.ITEM');
        expect(column().textContent).not.toContain('BITCOIN');
    });

    it('writes hidden and direction-turning characters in a ticker as visible codes', () => {
        const tick = 'AB\u202EC\u200BD';
        open({ linked_tokens: [token(tick)] });
        const shown = 'AB\\u{202E}C\\u{200B}D';
        const link = screen.getByRole('link', { name: shown });
        expect(link.getAttribute('title')).toBe(shown);
        expect(link.getAttribute('href')).toBe(`/TBTC/token/${encodeURIComponent(tick)}`);
    });

    it('renders an untrusted ticker as text and encodes the token route', () => {
        open({ linked_tokens: [token('<b>/?#')] });
        const link = screen.getByRole('link', { name: '<b>/?#' });
        expect(link.getAttribute('href')).toBe('/TBTC/token/%3Cb%3E%2F%3F%23');
        expect(link.querySelector('b')).toBeNull();
    });

    it('keeps the row visible across ledger, fees and proof tabs', () => {
        open({ linked_tokens: [token('GODJEKAF')] });
        const link = screen.getByRole('link', { name: 'GODJEKAF' });
        for (const tab of ['Credits', 'Debits', 'Escrows', 'Fees', 'Proof', 'Details']) {
            fireEvent.click(screen.getByRole('tab', { name: tab }));
            expect(screen.getByRole('link', { name: 'GODJEKAF' })).toBe(link);
            expect(screen.getByRole('tabpanel').contains(link)).toBe(false);
        }
    });

    it('keeps native links focusable', () => {
        open({ linked_tokens: [token('FIRST'), token('SECOND')] });
        const link = screen.getByRole('link', { name: 'SECOND' });
        link.focus();
        expect(document.activeElement).toBe(link);
        expect(link.tabIndex).toBe(0);
    });

    it.each([
        {},
        { linked_tokens: null },
        { action_format: 2, linked_tokens: [token('HIDDEN')] },
        { file_part: { manifest_action_index: 7 }, linked_tokens: [token('HIDDEN')] },
        { action: 'SEND', linked_tokens: [token('HIDDEN')] },
    ])('keeps older responses, file parts and other actions unchanged for %j', fields => {
        open(fields);
        expect(screen.queryByText(/^Linked Tokens?$/)).toBeNull();
        expect(screen.queryByRole('link', { name: 'HIDDEN' })).toBeNull();
        expect(screen.getByRole('tabpanel').textContent).not.toContain('Linked tokens');
    });

    it('spaces the icon by the row gap and bounds each line with an ellipsis', () => {
        const css = source('pages/action/action.module.css');
        const entity = source('parts/entityHeader.module.css');
        const parts = source('parts/parts.module.css');
        expect(css).toMatch(/\.linkedToken\s*\{[^}]*gap: var\(--xc-space-1\);[^}]*min-width: 0;[^}]*max-width: 100%;/);
        expect(css).toMatch(/\.linkedToken > img\s*\{[^}]*margin-right: 0;/);
        expect(css).toMatch(/\.linkedToken > span\s*\{[^}]*min-width: 0;[^}]*overflow: hidden;[^}]*text-overflow: ellipsis;[^}]*white-space: nowrap;/);
        expect(entity).toMatch(/@media \(max-width: 720px\)[\s\S]*\.sheet\s*\{\s*grid-template-columns: minmax\(0, 1fr\);/);
        expect(parts).toMatch(/grid-template-columns: minmax\(6rem, 40%\) minmax\(0, 1fr\);/);
    });
});
