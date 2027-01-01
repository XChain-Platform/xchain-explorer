import { cleanup, fireEvent, render } from '@testing-library/react';
import { afterEach, describe, expect, it } from 'vitest';
import { TokenPage } from '../../src/pages/token/TokenPage.jsx';
import { PublishedInfo } from '../../src/pages/token/PublishedInfo.jsx';
import { Stage } from '../../src/pages/token/Stage.jsx';
import { publishedInfo, fileCountLabel } from '../../src/pages/token/publishedInfo.js';
import { loadTis } from '../../src/tis/loadTis.js';
import { apiClient } from '../../src/api/client.js';
import { rawFilePathRule } from '../../src/tis/dataRefs.js';
import { OverviewTab } from '../../src/pages/token/OverviewTab.jsx';
import tokenFixture from '../fixtures/testnet/TDOGE_api_token_VELVETDUCK-65cf8737504e.json';
import networkFixture from '../fixtures/testnet/TDOGE_api_network-7c19858413bf.json';

afterEach(cleanup);

const client = {
    read: async (endpoint) => endpoint === 'token' ? tokenFixture.body : { data: [] },
    readNetwork: async () => networkFixture.body,
    readCount: async () => ({ total: 0, data: [] }),
};

describe('token file field types', () => {
    it.each([{}, [], ['text'], true, null])('treats nontext website %j as missing', (website) => {
        expect(publishedInfo({ website }).website).toBeNull();
    });

    it.each([{}, [], ['text'], true, null])('ignores nontext file labels %j', (value) => {
        const view = render(<PublishedInfo tis={{
            name: value, description: value, website: value,
            files: [{ title: value, name: value, type: value }],
            categories: [{ type: value, data: value }],
        }} />);
        expect(view.container.textContent).not.toContain('[object Object]');
        expect(publishedInfo({ files: [{ title: value, name: 'fallback', type: value }] }).files[0])
            .toEqual({ title: 'fallback', name: 'fallback', type: undefined });
    });

    it('keeps numeric file and stage labels as text', () => {
        expect(publishedInfo({ website: 7 }).website).toEqual({ text: '7', href: null });
        expect(publishedInfo({ files: [{ title: 7, name: 8, type: 9 }] }).files[0])
            .toEqual({ title: '7', name: '8', type: '9' });
        const view = render(<Stage tis={{ images: [{ title: 7, data: '' }] }} />);
        expect(view.getByText('7')).toBeTruthy();
    });

    it.each([{}, [], { toString: 1, valueOf: 1 }])('ignores invalid stage labels %j', (value) => {
        const view = render(<Stage tis={{
            images: [{ name: value, title: value, data: '' }, { title: value, data: '' }],
        }} />);
        expect(view.container.textContent).not.toContain('[object Object]');
        expect(view.container.querySelector('img')).toBeNull();
    });

    it.each(['images', 'files', 'contacts', 'categories', 'social', 'audio', 'video', 'dns'])('treats a legacy %s object as a missing list', async (field) => {
        const result = await loadTis('https://example.test/token.json', {
            readMetadata: async () => ({ status: 200, text: JSON.stringify({ icon: 'https://example.test/icon.png', [field]: {} }) }),
        });
        expect(result.state).toBe('ok');
    });

    it.each([{}, [], { toString: 1, valueOf: 1 }])('keeps the full page when loaded fields contain %j', async (value) => {
        const body = {
            name: value, description: value, website: value,
            files: [{ title: value, name: value, type: value }],
            images: [{ title: value, name: value, role: value, data: value }],
            categories: [{ type: value, data: value }],
        };
        const view = render(<TokenPage coin="TDOGE" tick="VELVETDUCK" client={client}
            readMetadata={async () => ({ status: 200, text: JSON.stringify(body) })} />);
        await view.findByRole('heading', { name: 'Published information' });
        expect(view.container.textContent).not.toContain('[object Object]');
        expect(view.queryByText(/could not be read|Could not load/)).toBeNull();
    });

    it('caps lists in render helpers as well as the loader', () => {
        const tis = {
            files: Array(300).fill({ title: 'File' }),
            images: Array(300).fill({ title: 'Picture', data: 'https://example.test/image.png' }),
            categories: Array(300).fill({ type: 'art', data: 'digital' }),
        };
        expect(publishedInfo(tis).files).toHaveLength(256);
        expect(publishedInfo(tis).categories).toHaveLength(128);
        expect(fileCountLabel(tis).count).toBe(256);
        const view = render(<Stage tis={tis} />);
        expect(view.container.querySelectorAll('img')).toHaveLength(256);
    });
});

describe('token file links and frame', () => {
    it.each(['images', 'audio', 'video'])('shows on-chain %s on the stage with encoded API parameters', async (field) => {
        const rawPath = (coin, index) => apiClient.url('fileRaw', { COIN: coin, INDEX: index });
        const { tis } = await loadTis('action:9', {
            coin: 'TDOGE', rawPath,
            readMetadata: async () => ({ status: 200, text: JSON.stringify({
                [field]: [{ title: 'On-chain media', data_ref: 'action:LTC:8' }],
            }) }),
        });
        const view = render(<Stage tis={tis} isFilePath={rawFilePathRule(rawPath, ['TLTC'])} media="always" />);
        const element = field === 'images' ? 'img' : field;
        expect(view.container.querySelector(`${element}[src="/TLTC/api/file/8/raw"]`)).toBeTruthy();
    });

    it.each([
        ['images', 'img', { name: 'Artwork' }],
        ['audio', 'audio', { name: 'Track' }],
        ['video', 'video', { name: 'Movie' }],
    ])('renders on-chain header icons and %s using the API URL builder', async (field, element, item) => {
        const body = {
            images: [{ name: 'icon', data_ref: 'action:7' }],
            [field]: [
                ...(field === 'images' ? [{ name: 'icon', data_ref: 'action:7' }] : []),
                { ...item, data_ref: 'action:LTC:8' },
            ],
        };
        const view = render(<TokenPage coin="TDOGE" tick="VELVETDUCK"
            client={{ ...client, url: apiClient.url }}
            readMetadata={async () => ({ status: 200, text: JSON.stringify(body) })} />);
        await view.findByRole('heading', { name: 'Published information' });
        expect(view.container.querySelector('img')?.getAttribute('src')).toBe('/TDOGE/api/file/7/raw');
        expect(view.container.querySelector(`${element}[src="/TLTC/api/file/8/raw"]`)).toBeTruthy();
    });

    it('adds website relationship flags while preserving the browsing target', () => {
        const view = render(<PublishedInfo tis={{ website: 'https://example.test/' }} />);
        const link = view.getByRole('link');
        expect(link.getAttribute('rel')).toBe('noopener noreferrer nofollow');
        expect(link.getAttribute('target')).toBeNull();
    });

    it('omits only modal permission from the interactive frame', () => {
        const view = render(<Stage tis={{ html: '<p>Content</p>' }} />);
        fireEvent.click(view.getByRole('button', { name: 'Load interactive content' }));
        expect(view.getByTitle('Interactive content').getAttribute('sandbox'))
            .toBe('allow-scripts allow-popups allow-forms allow-presentation');
    });

    it.each(['http://example.test/icon.png', 'data:image/png,x', '//example.test/icon.png', {}, '/unexpected/path'])('refuses header icon %j', async (data) => {
        const view = render(<TokenPage coin="TDOGE" tick="VELVETDUCK" client={client} tis={{ images: [{ name: 'icon', data }] }} />);
        await view.findByRole('heading', { name: 'Published information' });
        const images = [...view.container.querySelectorAll('img')];
        expect(images.some((image) => image.getAttribute('src') === String(data))).toBe(false);
        expect(images.some((image) => /icon/.test(image.getAttribute('src') ?? ''))).toBe(true);
    });

    it.each(['https://example.test/icon.png', '/TDOGE/api/file/7/raw'])('keeps approved header icon %s', async (data) => {
        const pathClient = { ...client, url: (endpoint, params) => endpoint === 'fileRaw'
            ? `/${params.COIN}/api/file/${params.INDEX}/raw` : '/icon/fallback' };
        const view = render(<TokenPage coin="TDOGE" tick="VELVETDUCK" client={pathClient} tis={{ images: [{ name: 'icon', data }] }} />);
        await view.findByRole('heading', { name: 'Published information' });
        expect([...view.container.querySelectorAll('img')].some((image) => image.getAttribute('src') === data)).toBe(true);
    });
});

describe('token list limit notices', () => {
    it('shows the notice when legacy description image extraction reaches its cap', async () => {
        const { tis } = await loadTis('https://example.test/token.json', {
            readMetadata: async () => ({ status: 200, text: JSON.stringify({
                asset: 'Example',
                description: Array.from({ length: 257 }, (_, index) => `https://example.test/${index}.png`).join(' '),
            }) }),
        });
        const view = render(<OverviewTab tis={tis} />);
        expect(view.getByText('Images (first 256 shown)')).toBeTruthy();
    });

    it.each([false, true])('shows notices after loading capped lists, legacy=%s', async (legacy) => {
        const body = {
            ...(legacy ? { asset: 'Example' } : {}),
            files: Array(257).fill({ title: 'File' }),
            images: Array(257).fill({ title: 'Image', data: 'https://example.test/image.png' }),
            audio: Array(257).fill({ title: 'Track' }),
            video: Array(257).fill({ title: 'Movie' }),
            categories: Array(129).fill({ type: 'art', data: 'digital' }),
        };
        const { tis } = await loadTis('https://example.test/token.json', {
            readMetadata: async () => ({ status: 200, text: JSON.stringify(body) }),
        });
        const view = render(<OverviewTab tis={tis} />);
        expect(view.getByText('first 256 files shown')).toBeTruthy();
        expect(view.getByText('Files (first 256 shown)')).toBeTruthy();
        expect(view.getByText('Categories (first 128 shown)')).toBeTruthy();
        expect(view.getByText('Images (first 256 shown)')).toBeTruthy();
        expect(view.getByText('Audio (first 256 shown)')).toBeTruthy();
        expect(view.getByText('Video (first 256 shown)')).toBeTruthy();
    });

    it.each([1, 256])('keeps lists of %s within the limits free of notices', async (count) => {
        const body = {
            files: Array(count).fill({ title: 'File' }),
            images: Array(count).fill({ title: 'Image', data: 'https://example.test/image.png' }),
            audio: Array(count).fill({ title: 'Track' }),
            video: Array(count).fill({ title: 'Movie' }),
            categories: Array(Math.min(count, 128)).fill({ type: 'art', data: 'digital' }),
        };
        const { tis } = await loadTis('https://example.test/token.json', {
            readMetadata: async () => ({ status: 200, text: JSON.stringify(body) }),
        });
        const view = render(<OverviewTab tis={tis} />);
        expect(view.queryByText(/first \d+ shown/)).toBeNull();
    });

    it('shows notices for capped lists passed straight to render helpers', () => {
        const view = render(<OverviewTab tis={{
            files: Array(257).fill({ title: 'File' }),
            images: Array(257).fill({ title: 'Image' }),
            audio: Array(257).fill({ title: 'Track' }),
            video: Array(257).fill({ title: 'Movie' }),
            categories: Array(129).fill({ type: 'art', data: 'digital' }),
        }} />);
        for (const label of ['Files', 'Images', 'Audio', 'Video']) {
            expect(view.getByText(`${label} (first 256 shown)`)).toBeTruthy();
        }
        expect(view.getByText('Categories (first 128 shown)')).toBeTruthy();
    });
});
