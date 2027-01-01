// Copyright © 2025-2026 Dankest, LLC
// SPDX-License-Identifier: AGPL-3.0-or-later

import { act, cleanup, fireEvent, render, waitFor } from '@testing-library/react';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { PublishedInfo } from '../../src/pages/token/PublishedInfo.jsx';
import { TokenPage } from '../../src/pages/token/TokenPage.jsx';
import tokenFixture from '../fixtures/testnet/TDOGE_api_token_VELVETDUCK-65cf8737504e.json';
import networkFixture from '../fixtures/testnet/TDOGE_api_network-7c19858413bf.json';

const FILE = { action: 'FILE', action_index: '152947', name: 'HASHWALL.MANIFESTO.json' };
const NAME = FILE.name;

afterEach(() => {
    cleanup();
    window.history.replaceState(null, '', '/');
});

async function details(description, { coin = 'BTC', action = async () => FILE } = {}) {
    window.history.replaceState(null, '', '/?tab=details');
    const client = {
        read: vi.fn(async (endpoint, ...rest) => {
            if (endpoint === 'action') return action(...rest);
            return endpoint === 'token'
                ? { ...tokenFixture.body, info: { ...tokenFixture.body.info, tick: 'NOTE', description } }
                : { data: [] };
        }),
        readNetwork: vi.fn(async () => networkFixture.body),
        readCount: vi.fn(async () => ({ data: [], total: 0 })),
    };
    const view = render(<TokenPage coin={coin} tick="NOTE" client={client}
        readMetadata={async () => ({ status: 404, text: '' })} />);
    const label = await view.findByText('Description', { selector: 'dt' });
    const actionReads = () => client.read.mock.calls.filter(([endpoint]) => endpoint === 'action');
    return { view, cell: label.nextElementSibling, actionReads };
}

describe('the Description row of a linked file action', () => {
    it('shows the name of the file and opens its content', async () => {
        const { view, cell, actionReads } = await details('action:152947');
        await waitFor(() => expect(cell.textContent).toBe(NAME));
        const link = cell.querySelector('a');
        expect(link.getAttribute('href')).toBe('/BTC/action/152947?tab=file');
        expect(link.title).toBe(NAME);
        expect(link.hasAttribute('target')).toBe(false);
        expect(actionReads()).toEqual([['action', { COIN: 'BTC', INDEX: '152947' }]]);

        fireEvent.click(view.getByRole('tab', { name: /^Overview/ }));
        fireEvent.click(view.getByRole('tab', { name: /^Details/ }));
        expect((await view.findByRole('link', { name: NAME })).getAttribute('href')).toBe('/BTC/action/152947?tab=file');
        expect(actionReads()).toHaveLength(1);
    });

    it.each([
        ['action:9', 'TBTC', 'TBTC'],
        ['action:DOGE:9', 'TBTC', 'TDOGE'],
        ['ACTION:ltc:9', 'BTC', 'LTC'],
    ])('keeps %s on %s in its network', async (description, coin, target) => {
        const { cell, actionReads } = await details(description, { coin });
        await waitFor(() => expect(cell.textContent).toBe(NAME));
        expect(cell.querySelector('a').getAttribute('href')).toBe(`/${target}/action/9?tab=file`);
        expect(actionReads()).toEqual([['action', { COIN: target, INDEX: '9' }]]);
    });

    it('shows the description until the name is there', async () => {
        let answer;
        const { cell } = await details('action:9', { action: () => new Promise((resolve) => { answer = resolve; }) });
        expect(cell.textContent).toBe('action:9');
        expect(cell.querySelector('a').getAttribute('href')).toBe('/BTC/action/9?tab=file');
        await act(async () => answer(FILE));
        expect(cell.textContent).toBe(NAME);
    });

    it.each([
        ['a failed read', async () => { throw new Error('unavailable'); }],
        ['a read that throws at once', () => { throw new RangeError('Invalid coin'); }],
        ['no answer', async () => null],
        ['no name', async () => ({ ...FILE, name: null })],
        ['an empty name', async () => ({ ...FILE, name: '  ' })],
        ['a name that is no text', async () => ({ ...FILE, name: { toString: 1 } })],
        ['another kind of action', async () => ({ ...FILE, action: 'SEND' })],
    ])('keeps the description as the link text after %s', async (_name, action) => {
        const { view, cell, actionReads } = await details('action:9', { action });
        await act(async () => {});
        expect(actionReads()).toHaveLength(1);
        expect(cell.textContent).toBe('action:9');
        expect(cell.querySelector('a').getAttribute('href')).toBe('/BTC/action/9?tab=file');
        expect(view.getByText('Tick ID', { selector: 'dt' })).toBeTruthy();
    });

    it('shows a hostile name as harmless text and never in the address', async () => {
        const name = `<img src=x onerror=alert(1)>\u202Enosj\u0007\u2066.json?tab=proof${'x'.repeat(5000)}`;
        const { cell } = await details('action:9', { action: async () => ({ ...FILE, name }) });
        await waitFor(() => expect(cell.textContent).toContain('onerror'));
        const link = cell.querySelector('a');
        expect(cell.querySelector('img')).toBeNull();
        for (const text of [link.textContent, link.title]) {
            expect(text).not.toMatch(/[\p{Cc}\u200e\u200f\u202a-\u202e\u2066-\u2069]/u);
            expect(text).toContain('x'.repeat(5000));
        }
        expect(link.className).toMatch(/ellipsis/);
        expect(link.getAttribute('href')).toBe('/BTC/action/9?tab=file');
    });
});

describe('the Description row of other descriptions', () => {
    it('links the address of a JSON file and keeps its hash as text', async () => {
        const hash = `;${'ab'.repeat(32)}`;
        const { cell, actionReads } = await details(`https://example.test/a.json${hash}`);
        const link = cell.querySelector('a');
        expect(link.textContent).toBe('https://example.test/a.json');
        expect(link.getAttribute('href')).toBe('https://example.test/a.json');
        expect(link.target).toBe('_blank');
        expect(link.rel).toBe('noopener noreferrer nofollow');
        expect(cell.textContent).toBe(`https://example.test/a.json${hash}`);
        expect(actionReads()).toHaveLength(0);
    });

    it.each([
        'A plain description', 'javascript:alert(1)//a.json', 'javascript:1/a.json', 'ipfs://cid/a.json',
        'see action:9', 'action:XCP:9', '<script>alert(1)</script><img src=x onerror=alert(1)>',
    ])('shows %s as text without a link or a further read', async (description) => {
        const { cell, actionReads } = await details(description);
        expect(cell.textContent).toBe(description);
        expect(cell.querySelector('a, img, script')).toBeNull();
        expect(actionReads()).toHaveLength(0);
    });
});

describe('a long published description', () => {
    const lines = (count) => Array.from({ length: count }, (_, index) => `line ${index + 1}`).join('\n');

    it.each([
        ['lines', lines(41), lines(40)],
        ['characters', 'x'.repeat(4001), 'x'.repeat(4000)],
        ['characters with a pair at the cut', `${'x'.repeat(3999)}\u{1F512}x`, 'x'.repeat(3999)],
    ])('shows its beginning and a button for too many %s', (_name, text, start) => {
        for (const props of [{ tis: { description: text } }, { tis: null, plainDescription: text }]) {
            const view = render(<PublishedInfo {...props} />);
            const shown = view.container.querySelector('[class*="p-description"]');
            expect(shown.textContent).toBe(start);
            fireEvent.click(view.getByRole('button', { name: 'Show all' }));
            expect(shown.textContent).toBe(text);
            expect(document.activeElement).toBe(shown);
            expect(view.queryByRole('button')).toBeNull();
            view.unmount();
        }
    });

    it.each([['40 lines', lines(40)], ['4,000 characters', 'x'.repeat(4000)]])('has no button at %s', (_name, text) => {
        const view = render(<PublishedInfo tis={{ description: text }} />);
        expect(view.container.querySelector('[class*="p-description"]').textContent).toBe(text);
        expect(view.queryByRole('button')).toBeNull();
    });

    it('starts again with the beginning of another description', () => {
        const view = render(<PublishedInfo tis={{ description: lines(50) }} />);
        fireEvent.click(view.getByRole('button', { name: 'Show all' }));
        view.rerender(<PublishedInfo tis={{ description: `${lines(50)}!` }} />);
        expect(view.getByRole('button', { name: 'Show all' })).toBeTruthy();
    });
});
