// Copyright © 2025-2026 Dankest, LLC
// SPDX-License-Identifier: AGPL-3.0-or-later

import { createRequire } from 'node:module';
import { act, cleanup, fireEvent, render, screen, waitFor, within } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { ActionPage } from '../../src/pages/action/ActionPage.jsx';
import { setPreference } from '../../src/shell/preferences.js';
import { fakeAddress } from '../helpers/fakeAddress.js';

const COIN = 'TBTC';
const INDEX = '150608';
const SOURCE = 'tb1qsource000000000000000000000000000000000';
const require = createRequire(import.meta.url);
const actionPageReaders = require('../../../src/db/readers/action_detail_io/action_page.js');
const transferReaders = require('../../../src/db/readers/action_lists/transfers.js');
const addressReaders = require('../../../src/db/readers/entities/addresses.js');

function action(count) {
    return {
        miss: false,
        action: {
            action: 'SEND', action_index: INDEX, source: SOURCE, status: 'valid',
            counts: { sends: count, credits: count, debits: 1, escrows: 0 },
            totals: { sends: [{ tick: 'TOK', amount: String(count) }] },
            tx_data_preview: 'SEND|0|TOK'
        }
    };
}

function pageRows(kind, page, total) {
    const length = Math.min(50, total - ((page - 1) * 50));
    return Array.from({ length: Math.max(0, length) }, (_, index) => ({
        action_index: INDEX,
        source: SOURCE,
        destination: `tb1qdestination${page}-${index}`,
        address: `tb1qaddress${page}-${index}`,
        tick: 'TOK',
        amount: '1',
        status: 'valid',
        kind
    }));
}

function clientFor(total) {
    return {
        read: vi.fn(async (name, params, options = {}) => {
            const page = Number(options.query?.page || 1);
            if(name === 'actionSends') return { data: pageRows('sends', page, total), total };
            if(name === 'actionCredits') return { data: pageRows('credits', page, total), total };
            if(name === 'actionDebits') return { data: pageRows('debits', page, 1), total: 1 };
            if(name === 'actionEscrows') return { data: [], total: 0 };
            throw new Error(`unexpected endpoint ${name}`);
        })
    };
}

const LIST_READERS = Object.freeze({
    actionSends: [transferReaders.getSends, 'sends'],
    actionCredits: [addressReaders.getCredits, 'credits'],
    actionDebits: [addressReaders.getDebits, 'debits'],
    actionEscrows: [addressReaders.getEscrows, 'escrows'],
});

function readerRows(kind, count) {
    return Array.from({ length: count }, (_, index) => ({
        action_index: INDEX,
        source: SOURCE,
        destination: fakeAddress(`${kind}-row-${index}`),
        address: fakeAddress(`${kind}-row-${index}`),
        tick: 'TOK',
        amount: String(index + 1),
        status: 'valid',
    }));
}

async function readerBackedFixture(count) {
    const rows = Object.fromEntries(
        ['sends', 'credits', 'debits', 'escrows'].map(kind => [kind, readerRows(kind, count)]),
    );
    const stats = await actionPageReaders.getActionPageStats.call({
        doQuery: async () => ['sends', 'credits', 'debits', 'escrows'].map(kind => ({
            kind, tick: 'TOK', row_count: rows[kind].length, amount: String(rows[kind].length),
        })),
    }, {}, INDEX);
    const summary = {
        ...action(count),
        action: {
            ...action(count).action,
            counts: stats.counts,
            totals: stats.totals,
            sends: rows.sends.slice(0, 3),
            credits: rows.credits.slice(0, 3),
            debits: rows.debits.slice(0, 3),
            escrows: rows.escrows.slice(0, 3),
        },
    };
    const calls = [];
    const client = {
        read: vi.fn(async (name, params, options = {}) => {
            const entry = LIST_READERS[name];
            if(!entry) throw new Error(`unexpected endpoint ${name}`);
            const [reader, kind] = entry;
            const limit = Number(options.query?.limit || 50);
            const page = Number(options.query?.page || 1);
            const config = {
                coin: COIN,
                type: 'api',
                data: {
                    type: 'action', search: INDEX, query: options.query,
                    sql: {
                        apiOffset: (page - 1) * limit, limit, order: 'DESC',
                        where: { data: 'm.action_index=?', offset: '', offsetArgs: [] },
                    },
                },
            };
            const plan = await reader.call({
                util: { isNull: value => value == null },
                doQuery: async () => [{ COLUMN_NAME: 'leg_ordinal' }],
            }, config);
            calls.push({ kind, page, plan });
            return {
                data: rows[kind].slice(config.data.sql.apiOffset, config.data.sql.apiOffset + limit),
                total: rows[kind].length,
            };
        }),
    };
    return { calls, client, rows, summary };
}

function visibleRowIds(container, kind) {
    const key = kind === 'sends' ? 'destination' : 'address';
    return [...container.querySelectorAll('tbody tr')].map(row => {
        const links = row.querySelectorAll('a[title]');
        const title = links[links.length - 1]?.getAttribute('title');
        if(title) return title;
        const text = row.textContent;
        return text.match(new RegExp(`${kind}-row-\\d+`))?.[0] ?? `${key}:missing`;
    });
}

// Look and click inside this render only, and stop once the test has ended or its page is gone.
async function walkPages({ view, pageCount, kind, signal }, collect) {
    const { container } = view;
    const over = () => signal.aborted || !container.isConnected;
    for(let page = 1; page <= pageCount && !over(); page++) {
        await waitFor(
            () => expect(container.textContent.includes(`Loading ${kind}...`)).toBe(false),
            { container },
        );
        if(over()) return;
        collect();
        if(page < pageCount) fireEvent.click(container.querySelector('button[aria-label="Next"]'));
    }
}

async function turnEveryPage(view, total, kind, signal) {
    const pageCount = Math.max(1, Math.ceil(total / 50));
    const seen = [];
    await walkPages({ view, pageCount, kind, signal }, () => seen.push(...visibleRowIds(view.container, kind)));
    return seen;
}

beforeEach(() => setPreference('rows', 50));
afterEach(() => {
    cleanup();
    window.localStorage.clear();
});

describe.each([10, 4310, 16299])('ActionPage paging at %i recipients', (total) => {
    it('asks for no recipients while Details is open', async () => {
        window.history.replaceState(null, '', `/TBTC/action/${INDEX}`);
        const client = clientFor(total);
        const view = render(<ActionPage coin={COIN} index={INDEX} data={action(total)} client={client} />);

        const value = (label) => screen.getByText(label, { selector: 'dt' }).nextElementSibling.textContent;
        expect(value('Recipients')).toBe(total.toLocaleString());
        expect(value('Total sent')).toContain(`${total.toLocaleString()}`);
        await act(async () => {});
        expect(client.read).not.toHaveBeenCalled();
        expect(view.container.querySelector('table')).toBeNull();
    });

    it('keeps the Credits requests and drawn rows bounded', async () => {
        window.history.replaceState(null, '', `/TBTC/action/${INDEX}?tab=credits`);
        const client = clientFor(total);
        const view = render(<ActionPage coin={COIN} index={INDEX} data={action(total)} client={client} />);

        await waitFor(() => expect(view.container.querySelectorAll('tbody tr').length).toBe(Math.min(total, 50)));
        expect(client.read).toHaveBeenCalledTimes(1);
        expect(client.read).toHaveBeenCalledWith('actionCredits', { COIN, INDEX }, {
            query: { view: 'rows', limit: 50 }
        });
    });

    it('labels its tabs with words only', () => {
        window.history.replaceState(null, '', `/TBTC/action/${INDEX}`);
        render(<ActionPage coin={COIN} index={INDEX} data={action(total)} client={clientFor(total)} />);
        const tabs = screen.getAllByRole('tab');
        expect(tabs).toHaveLength(6);
        for(const tab of tabs) expect(tab.textContent).not.toMatch(/\d/);
    });
});

describe('ActionPage page controls and fallback', () => {
    it('reloads the URL page, clamps it, and keeps the opening read count at one', async () => {
        window.history.replaceState(null, '', `/TBTC/action/${INDEX}?tab=credits&page=999&rows=50`);
        const client = clientFor(4310);
        render(<ActionPage coin={COIN} index={INDEX} data={action(4310)} client={client} />);

        await waitFor(() => expect(screen.getAllByText('Page 87 of 87')).toHaveLength(2));
        expect(client.read.mock.calls.at(-1)[2].query.page).toBe(87);
        expect(new URLSearchParams(window.location.search).get('page')).toBe('87');
    });

    it('corrects a malformed URL page to page one with one opening read', async () => {
        window.history.replaceState(null, '', `/TBTC/action/${INDEX}?tab=credits&page=wrong&rows=50`);
        const client = clientFor(63);
        render(<ActionPage coin={COIN} index={INDEX} data={action(63)} client={client} />);

        await waitFor(() => expect(screen.getAllByText('Page 1 of 2')[0]).toBeTruthy());
        expect(client.read).toHaveBeenCalledTimes(1);
        expect(client.read.mock.calls[0][2].query.page ?? 1).toBe(1);
        expect(Object.fromEntries(new URLSearchParams(window.location.search))).toEqual({ tab: 'credits' });
    });

    it('moves an old paged Details link to the same Credits page', async () => {
        window.history.replaceState(null, '', `/TBTC/action/${INDEX}?page=3&rows=50`);
        const client = clientFor(4310);
        render(<ActionPage coin={COIN} index={INDEX} data={action(4310)} client={client} />);

        await waitFor(() => screen.getAllByText('Page 3 of 87')[0]);
        expect(screen.getByRole('tab', { name: 'Credits' }).getAttribute('aria-selected')).toBe('true');
        expect(client.read.mock.calls.map(call => call[0])).toEqual(['actionCredits']);
    });

    it('writes page turns to the URL and reopening the Credits tab starts page one', async () => {
        window.history.replaceState(null, '', `/TBTC/action/${INDEX}?tab=credits`);
        const client = clientFor(4310);
        render(<ActionPage coin={COIN} index={INDEX} data={action(4310)} client={client} />);
        await waitFor(() => screen.getAllByText('Page 1 of 87')[0]);

        fireEvent.click(screen.getAllByRole('button', { name: 'Next' })[0]);
        await waitFor(() => screen.getAllByText('Page 2 of 87')[0]);
        expect(Object.fromEntries(new URLSearchParams(window.location.search)))
            .toMatchObject({ page: '2', rows: '50' });

        await act(async () => {
            const moved = new Promise(resolve => window.addEventListener('popstate', resolve, { once: true }));
            window.history.back();
            await moved;
        });
        await waitFor(() => screen.getAllByText('Page 1 of 87')[0]);
        expect(Object.fromEntries(new URLSearchParams(window.location.search))).toEqual({ tab: 'credits' });

        fireEvent.click(screen.getAllByRole('button', { name: 'Next' })[0]);
        await waitFor(() => screen.getAllByText('Page 2 of 87')[0]);
        fireEvent.click(screen.getByRole('tab', { name: 'Details' }));
        fireEvent.click(screen.getByRole('tab', { name: 'Credits' }));
        await waitFor(() => screen.getAllByText('Page 1 of 87')[0]);
        expect(client.read.mock.calls.at(-1)[0]).toBe('actionCredits');
        expect(client.read.mock.calls.at(-1)[2].query.page ?? 1).toBe(1);
    });

    it('turns a nested list page without reading recipients or changing the URL', async () => {
        const data = action(63);
        data.action.counts.actions = 63;
        data.action.actions = Array.from({ length: 3 }, (_, index) => nestedRow('actions', index));
        window.history.replaceState(null, '', `/TBTC/action/${INDEX}`);
        const client = clientFor(63);
        client.read.mockImplementation(async (endpoint, params, options) => {
            if (endpoint === 'action') {
                const page = Number(options.query.page);
                return {
                    data: Array.from({ length: page === 1 ? 50 : 13 }, (_, offset) => (
                        nestedRow('actions', (page - 1) * 50 + offset)
                    )),
                    total: 63,
                };
            }
            throw new Error(`unexpected endpoint ${endpoint}`);
        });
        render(<ActionPage coin={COIN} index={INDEX} data={data} client={client} />);

        await waitFor(() => expect(screen.getAllByText('Page 1 of 2')[0]).toBeTruthy());
        const batchHeading = screen.getByRole('heading', { name: 'Batch actions' });
        fireEvent.click(within(batchHeading.parentElement).getAllByRole('button', { name: 'Next' })[0]);
        await waitFor(() => expect(within(batchHeading.parentElement).getAllByText('Page 2 of 2')[0]).toBeTruthy());
        expect(new URLSearchParams(window.location.search).get('page')).toBeNull();
        expect(client.read.mock.calls.every(call => call[0] === 'action')).toBe(true);
    });

    it('serves first, previous, next and last without drawing more than one page', async () => {
        window.history.replaceState(null, '', `/TBTC/action/${INDEX}?tab=credits`);
        const client = clientFor(4310);
        const view = render(<ActionPage coin={COIN} index={INDEX} data={action(4310)} client={client} />);
        await waitFor(() => screen.getAllByText('Page 1 of 87')[0]);

        fireEvent.click(screen.getAllByRole('button', { name: 'Next' })[0]);
        await waitFor(() => screen.getAllByText('Page 2 of 87')[0]);
        fireEvent.click(screen.getAllByRole('button', { name: 'Previous' })[0]);
        await waitFor(() => screen.getAllByText('Page 1 of 87')[0]);
        fireEvent.click(screen.getAllByRole('button', { name: 'Last' })[0]);
        await waitFor(() => screen.getAllByText('Page 87 of 87')[0]);
        fireEvent.click(screen.getAllByRole('button', { name: 'First' })[0]);
        await waitFor(() => screen.getAllByText('Page 1 of 87')[0]);

        expect(view.container.querySelectorAll('tbody tr').length).toBeLessThanOrEqual(50);
        expect(client.read.mock.calls.map(call => call[2]?.query?.page || 1))
            .toEqual([1, 2, 1, 87, 1]);
    });

    it('loads only the linked tab and only its open page', async () => {
        window.history.replaceState(null, '', '/TBTC/action/150608?tab=credits');
        const client = clientFor(4310);
        render(<ActionPage coin={COIN} index={INDEX} data={action(4310)} client={client} />);

        await waitFor(() => expect(client.read).toHaveBeenCalledTimes(1));
        expect(client.read.mock.calls[0][0]).toBe('actionCredits');
        expect(screen.getByRole('tab', { name: 'Credits' }).getAttribute('aria-selected')).toBe('true');
    });

});

const ROW_COUNTS = [3, 4, 50, 51, 63, 4310];

describe.each(ROW_COUNTS)('reader-backed action list parity at %i rows', (total) => {
    for(const kind of ['credits', 'debits', 'escrows']) {
        it(`shows every ${kind} row once and in reader order`, async ({ signal }) => {
            window.history.replaceState(null, '', `/TBTC/action/${INDEX}?tab=${kind}`);
            const fixture = await readerBackedFixture(total);
            const view = render(<ActionPage coin={COIN} index={INDEX} data={fixture.summary}
                client={fixture.client} />);

            const seen = await turnEveryPage(view, total, kind, signal);
            expect(seen).toEqual(fixture.rows[kind].map(row => row.address));
            expect(new Set(seen).size).toBe(total);
            const pages = Math.max(1, Math.ceil(total / 50));
            if(pages > 1) {
                expect(screen.getAllByText(`Page ${pages} of ${pages}`)[0]).toBeTruthy();
                expect(screen.getAllByText(new RegExp(`${total.toLocaleString()} results`))[0]).toBeTruthy();
            }
            if(total <= 3) expect(fixture.calls).toHaveLength(0);
            else {
                expect(fixture.calls.map(call => call.page))
                    .toEqual(Array.from({ length: Math.ceil(total / 50) }, (_, index) => index + 1));
                for(const call of fixture.calls) {
                    expect(call.plan[0]).toMatch(/LIMIT 50/);
                    expect(call.kind).toBe(kind);
                }
            }
        }, 120000);
    }
});

describe('action row read states', () => {
    it('reads a linked Credits page beside the action, and only once', async () => {
        window.history.replaceState(null, '', `/TBTC/action/${INDEX}?tab=credits`);
        const client = clientFor(4310);
        const rows = client.read.getMockImplementation();
        let answer;
        client.read.mockImplementation((name, params, options) => (name === 'action'
            ? new Promise(resolve => { answer = resolve; })
            : rows(name, params, options)));
        const view = render(<ActionPage coin={COIN} index={INDEX} client={client} />);

        await waitFor(() => expect(client.read.mock.calls.map(call => call[0]))
            .toEqual(['actionCredits', 'action']));
        await act(async () => answer({ ...action(4310).action }));
        await waitFor(() => expect(view.container.querySelectorAll('tbody tr').length).toBe(50));
        expect(client.read).toHaveBeenCalledTimes(2);
    });

    it('reports a failed first-page read the way every list does', async () => {
        window.history.replaceState(null, '', `/TBTC/action/${INDEX}?tab=credits`);
        const data = action(63);
        const client = clientFor(63);
        client.read.mockRejectedValueOnce(new Error('temporary read failure'));
        render(<ActionPage coin={COIN} index={INDEX} data={data} client={client} />);

        expect(screen.getByRole('status').textContent).toBe('Loading credits...');
        expect((await screen.findByRole('alert')).textContent).toBe('This list could not be loaded.');
        expect(client.read).toHaveBeenCalledTimes(1);
    });
});

function nestedRow(kind, index) {
    const marker = `${kind}-row-${index}-end`;
    if(kind === 'actions') return { action_index: index + 1, action: marker, status: 'valid' };
    if(kind === 'airdrops') return {
        list_action_index: index + 1, tick: 'TOK', amount: '1', memo: marker, status: 'valid',
    };
    if(kind === 'emissions') return { position: index, emitted_action: marker, action_index: index + 1 };
    if(kind === 'sections') return { section_index: index, chain: marker, block_index: index };
    if(kind === 'signers') return { pubkey: marker, sig: `sig-${index}` };
    if(kind === 'signatures') return { pubkey: marker, signature: `sig-${index}` };
    return { address: marker, tick: 'TOK' };
}

describe.each(ROW_COUNTS)('nested action lists at %i rows', (total) => {
    describe.each(['actions', 'airdrops', 'emissions', 'sections', 'signers', 'signatures', 'issues'])(
        'nested action list parity for %s',
        (kind) => {
        it('replaces an embedded preview with every reader page in order', async ({ signal }) => {
            const rows = Array.from({ length: total }, (_, index) => nestedRow(kind, index));
            window.history.replaceState(null, '', `/TBTC/action/${INDEX}`);
            const data = action(0);
            data.action.counts[kind] = rows.length;
            data.action[kind] = rows.slice(0, 3);
            const pages = [];
            const client = { read: vi.fn(async (endpoint, params, options) => {
                const page = Number(options.query.page);
                const config = {
                    data: {
                        search: INDEX,
                        type: kind,
                        query: options.query,
                        sql: { apiOffset: (page - 1) * 50, limit: 50 },
                    },
                };
                const plan = await actionPageReaders.getActionRows.call({
                    doQuery: async () => [{ signatures: JSON.stringify(rows) }],
                }, config);
                if(kind === 'signatures') expect(plan[0]).toEqual(rows.slice((page - 1) * 50, page * 50));
                else expect(plan[0]).toMatch(/LIMIT 50/);
                pages.push(page);
                return { data: rows.slice((page - 1) * 50, page * 50), total: rows.length };
            }) };
            const view = render(<ActionPage coin={COIN} index={INDEX} data={data} client={client} />);

            const shown = [];
            const pageCount = Math.max(1, Math.ceil(total / 50));
            await walkPages({ view, pageCount, kind, signal }, () => {
                shown.push(...(view.container.textContent.match(new RegExp(`${kind}-row-\\d+-end`, 'g')) ?? []));
            });
            expect(shown).toEqual(rows.map((row, index) => `${kind}-row-${index}-end`));
            if(total <= 3) {
                expect(pages).toEqual([]);
                expect(client.read).not.toHaveBeenCalled();
            } else {
                expect(pages).toEqual(Array.from({ length: pageCount }, (_, index) => index + 1));
                expect(client.read).toHaveBeenNthCalledWith(1, 'action', { COIN, INDEX }, {
                    query: { view: 'rows', section: kind, limit: 50, page: 1 },
                });
            }
        });
        },
    );
});

describe.each(['credits', 'debits', 'escrows'])('the %s tab under the rows-per-page setting', (kind) => {
    const endpoint = `action${kind[0].toUpperCase()}${kind.slice(1)}`;
    function listClient(total) {
        return { read: vi.fn(async (name, params, options) => {
            const limit = Number(options.query.limit);
            const page = Number(options.query.page || 1);
            const length = Math.max(0, Math.min(limit, total - ((page - 1) * limit)));
            return {
                data: Array.from({ length }, (_, index) => ({
                    address: fakeAddress(`${kind}-${page}-${index}`), tick: 'TOK', amount: '1',
                })),
                total,
            };
        }) };
    }
    function open(total) {
        const data = action(0);
        data.action.counts = { [kind]: total };
        window.history.replaceState(null, '', `/TBTC/action/${INDEX}?tab=${kind}`);
        const client = listClient(total);
        const view = render(<ActionPage coin={COIN} index={INDEX} data={data} client={client} />);
        return { client, view };
    }

    it.each([[10, 4310], [10, 100000], [100, 4310], [100, 100000]])(
        'reads and draws %i of %i rows with one read, and as many on the last page',
        async (size, total) => {
            setPreference('rows', size);
            const { client, view } = open(total);
            await waitFor(() => expect(view.container.querySelectorAll('tbody tr')).toHaveLength(size));
            expect(client.read.mock.calls).toEqual([[endpoint, { COIN, INDEX },
                { query: { view: 'rows', limit: size } }]]);
            const pages = Math.ceil(total / size).toLocaleString();
            expect(screen.getAllByText(`Page 1 of ${pages}`)).toHaveLength(2);

            fireEvent.click(screen.getAllByRole('button', { name: 'Last' })[1]);
            const lastPage = Math.ceil(total / size);
            const remainder = total - ((lastPage - 1) * size);
            await waitFor(() => expect(screen.getAllByText(`Page ${pages} of ${pages}`)).toHaveLength(2));
            await waitFor(() => expect(view.container
                .querySelector(`tbody a[title="${fakeAddress(`${kind}-${lastPage}-0`)}"]`)).toBeTruthy());
            expect(view.container.querySelectorAll('tbody tr')).toHaveLength(remainder);
            expect(client.read).toHaveBeenCalledTimes(2);
            expect(client.read.mock.calls[1][2].query.page).toBe(lastPage);
        },
    );

    it('reads a linked deeper page once, after the action', async () => {
        setPreference('rows', 10);
        window.history.replaceState(null, '', `/TBTC/action/${INDEX}?tab=${kind}&page=3&rows=10`);
        const client = listClient(95);
        const rows = client.read.getMockImplementation();
        client.read.mockImplementation((name, params, options) => (name === 'action'
            ? Promise.resolve({ ...action(0).action, counts: { [kind]: 95 } })
            : rows(name, params, options)));
        const view = render(<ActionPage coin={COIN} index={INDEX} client={client} />);
        await waitFor(() => expect(view.container.querySelectorAll('tbody tr')).toHaveLength(10));
        expect(client.read.mock.calls.map(call => call[0])).toEqual(['action', endpoint]);
    });

    it('pages the rows of an older server answer without asking for a list', async () => {
        setPreference('rows', 10);
        window.history.replaceState(null, '', `/TBTC/action/${INDEX}?tab=${kind}&page=2&rows=10`);
        const client = listClient(95);
        const held = Array.from({ length: 95 }, (_, row) => (
            { address: fakeAddress(`old-${kind}-${row}`), tick: 'TOK', amount: '1' }));
        client.read.mockImplementation(() => Promise.resolve(
            { ...action(0).action, counts: undefined, [kind]: held }));
        const view = render(<ActionPage coin={COIN} index={INDEX} client={client} />);
        await waitFor(() => expect(view.container.querySelector(`tbody a[title="${fakeAddress(`old-${kind}-10`)}"]`))
            .toBeTruthy());
        expect(view.container.querySelectorAll('tbody tr')).toHaveLength(10);
        expect(screen.getAllByText('Page 2 of 10')).toHaveLength(2);
        fireEvent.click(screen.getAllByRole('button', { name: 'Last' })[0]);
        await waitFor(() => expect(view.container.querySelectorAll('tbody tr')).toHaveLength(5));
        expect(screen.getAllByText('Page 10 of 10')).toHaveLength(2);
        expect(client.read.mock.calls.filter(call => call[0] === 'action')).toHaveLength(1);
    });

    it('has no pager when the tab is empty', async () => {
        const { client } = open(0);
        await screen.findByText(`No ${kind}`);
        expect(screen.queryByRole('navigation', { name: 'List pages' })).toBeNull();
        expect(client.read).not.toHaveBeenCalled();
    });
});
