// Copyright © 2025-2026 Dankest, LLC
// SPDX-License-Identifier: AGPL-3.0-or-later

import { act, cleanup, fireEvent, render, waitFor } from '@testing-library/react';
import { TextDecoder, TextEncoder } from 'node:util';
import { StrictMode } from 'react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { FileContent } from '../../../src/pages/action/FileContent.jsx';
import { IMAGE_LIMIT, TEXT_LIMIT, downloadName, fileDescriptor, textBlocks, textPreview } from '../../../src/pages/action/fileContent.js';
import { loadFileContent } from '../../../src/pages/action/loadFileContent.js';

const action = { action: 'FILE', action_format: 0, action_index: 773, status: 'valid', type: 'text/plain', name: 'note.txt' };
const path = '/TBTC/api/file/773/raw';
const client = { url: (_name, { COIN, INDEX }) => `/${COIN}/api/file/${INDEX}/raw` };
const encoder = new TextEncoder();
const parts = (size) => ({ action_format: 1, multipart: { status: 'complete', parts_received: 2, total_parts: 2, total_bytes: size } });
const response = (text, headers = {}) => new Response(text, { headers });

afterEach(() => { cleanup(); vi.restoreAllMocks(); vi.unstubAllGlobals(); });
beforeEach(() => {
    vi.stubGlobal('TextEncoder', TextEncoder);
    vi.stubGlobal('TextDecoder', TextDecoder);
    vi.spyOn(HTMLMediaElement.prototype, 'pause').mockImplementation(() => {});
    vi.spyOn(HTMLMediaElement.prototype, 'load').mockImplementation(() => {});
});

function observeSources(view) {
    const requests = [];
    // One element that is given the same source twice still loads it once.
    const seen = new WeakMap();
    const note = (elements) => {
        for (const element of elements) {
            const source = element.matches('img, audio, video') ? element.getAttribute('src') : null;
            if (source === null || seen.get(element) === source) continue;
            seen.set(element, source);
            requests.push(source);
        }
    };
    // A picture that shows at once is there before the observer starts.
    note(view.container.querySelectorAll('img, audio, video'));
    const observer = new MutationObserver((records) => {
        for (const record of records) {
            note(record.type === 'attributes' ? [record.target]
                : [...record.addedNodes].flatMap((node) => node.nodeType === 1
                    ? [node, ...node.querySelectorAll('img, audio, video')] : []));
        }
    });
    observer.observe(view.container, { childList: true, subtree: true, attributes: true, attributeFilter: ['src'] });
    return { requests, disconnect: () => observer.disconnect() };
}

describe('file content parts', () => {
    it('names the file, its type and its size above one text read', async () => {
        const fetchFile = vi.fn(async () => response('Uploaded text!'));
        const view = render(<FileContent action={action} coin="TBTC" client={client} fetchFile={fetchFile} />);
        expect(view.getByRole('status').textContent).toBe('Loading file…');
        expect(view.container.querySelector('header').textContent).toBe('note.txttext/plainDownload');
        await view.findByText('Uploaded text!');
        expect(view.container.querySelector('header').textContent).toBe('note.txttext/plain · 14 bytesDownload');
        expect(view.getByRole('heading', { name: 'note.txt' })).toBeTruthy();
        expect(fetchFile).toHaveBeenCalledTimes(1);
        expect(fetchFile.mock.calls[0][0]).toBe(path);
    });

    it.each(['text/html', 'image/svg+xml', 'application/xml', 'text/javascript'])('shows %s scripts only as source', async (type) => {
        const text = '<svg onload="alert(1)"><script>alert(1)</script></svg>';
        const view = render(<FileContent action={{ ...action, type, name: '<script>alert(1)</script>\u202e.txt', title: '<img onerror="alert(1)">' }}
            coin="TBTC" client={client} fetchFile={async () => response(text)} />);
        await waitFor(() => expect(view.container.querySelector('pre')?.textContent).toBe(text));
        expect(view.container.querySelector('script, img, iframe, object, embed')).toBeNull();
        expect(view.container.querySelector('h2').textContent).toContain('\\u{202E}');
        expect(view.getByRole('link').getAttribute('download')).not.toMatch(/[<>/\u202e]/);
    });

    it.each([
        [{ ...action, status: 'invalid' }, 'File content is unavailable for an invalid action.'],
        [{ ...action, multipart: { status: 'pending', parts_received: 3, total_parts: 7 } }, 'Still being uploaded: 3 of 7 parts'],
        [{ ...action, multipart: { status: 'mismatch' } }, 'The uploaded parts do not add up to the announced file.'],
        [{ ...action, file_part: { manifest_action_index: 12 } }, 'This is one part of a file. Open the main file'],
        [{ ...action, file_part: { manifest_action_index: null } }, 'This is one part of a file. Its main file is not indexed yet.'],
    ])('does not fetch unavailable actions %j', (data, text) => {
        const fetchFile = vi.fn();
        const view = render(<FileContent action={data} coin="TBTC" client={client} fetchFile={fetchFile} />);
        expect(view.container.textContent).toContain(text);
        expect(fetchFile).not.toHaveBeenCalled();
        if (data.file_part?.manifest_action_index) expect(view.getByRole('link').getAttribute('href')).toBe('/TBTC/action/12');
    });

    it.each([
        [undefined, 'Only holders of TOKEN can open this file.'],
        ['2.5', 'Only holders with at least 2.5 TOKEN can open this file.'],
    ])('explains the gate with minimum %s without fetching', (minimum, sentence) => {
        const fetchFile = vi.fn();
        const view = render(<FileContent action={{ ...action, gate_ticker: 'TOKEN', gate_min_amount: minimum }}
            coin="TBTC" client={client} fetchFile={fetchFile} />);
        expect(view.container.textContent).toContain(`${sentence} The explorer cannot decrypt it.`);
        expect(view.getByRole('link', { name: 'Download encrypted file' }).getAttribute('href')).toBe(path);
        expect(fetchFile).not.toHaveBeenCalled();
    });

    it.each([
        ['image/png', {}, null], ['image/jpeg', parts(IMAGE_LIMIT), null],
        ['image/png', parts(IMAGE_LIMIT + 1), 'Load image'], ['image/png', { action_format: 1 }, 'Load image'],
        ['video/mp4', {}, 'Play video'], ['audio/mpeg', {}, 'Play audio'],
    ])('assigns one raw source for %s with %j without a preliminary fetch', async (type, fields, button) => {
        const fetchFile = vi.fn(async () => response('not a media file'));
        const view = render(<FileContent action={{ ...action, ...fields, type }} coin="TBTC" client={client} fetchFile={fetchFile} />);
        const sources = observeSources(view);
        if (button) {
            expect(view.container.querySelector('img, audio, video')).toBeNull();
            expect(fetchFile).not.toHaveBeenCalled();
            fireEvent.click(view.getByRole('button', { name: button }));
        }
        await waitFor(() => expect(view.container.querySelector('img, audio, video')?.getAttribute('src')).toBe(path));
        await waitFor(() => expect(sources.requests).toEqual([path]));
        expect(fetchFile.mock.calls.length + sources.requests.length).toBe(1);
        fireEvent.error(view.container.querySelector('img, audio, video'));
        await view.findByText('No preview for this file');
        expect(view.getByRole('link', { name: 'Download' }).getAttribute('href')).toBe(path);
        expect(view.queryByRole('button', { name: 'Try again' })).toBeNull();
        expect(fetchFile).toHaveBeenCalledTimes(1);
        expect(fetchFile.mock.calls[0][1].headers.Range).toBe('bytes=0-0');
        sources.disconnect();
    });

    it.each(['text/plain', 'image/png', 'audio/mpeg'])('says that a %s file was published without content', async (type) => {
        const fetchFile = vi.fn(async () => Response.json({ code: 'FILE_NO_CONTENT' }, { status: 404 }));
        const view = render(<FileContent action={{ ...action, type }}
            coin="TBTC" client={client} fetchFile={fetchFile} />);
        if (type === 'audio/mpeg') fireEvent.click(view.getByRole('button', { name: 'Play audio' }));
        if (type !== 'text/plain') {
            await waitFor(() => expect(view.container.querySelector('img, audio')).not.toBeNull());
            fireEvent.error(view.container.querySelector('img, audio'));
        }
        await view.findByText('This file was published without any content. Only its details are on the blockchain.');
        expect(view.queryByRole('button')).toBeNull();
        expect(view.queryByRole('link')).toBeNull();
        expect(fetchFile).toHaveBeenCalledTimes(1);
    });

    it('loads a picture again after a server fault', async () => {
        const fetchFile = vi.fn(async () => new Response('', { status: 503 }));
        const view = render(<FileContent action={{ ...action, type: 'image/png' }} coin="TBTC" client={client} fetchFile={fetchFile} />);
        await waitFor(() => expect(view.container.querySelector('img')).not.toBeNull());
        fireEvent.error(view.container.querySelector('img'));
        await view.findByText('File content is unavailable right now.');
        fireEvent.click(view.getByRole('button', { name: 'Try again' }));
        await waitFor(() => expect(view.container.querySelector('img')?.getAttribute('src')).toBe(path));
        expect(fetchFile).toHaveBeenCalledTimes(1);
    });

    it.each([
        [409, { code: 'FILE_INCOMPLETE', parts_received: 3, total_parts: 7 }, 'Still being uploaded: 3 of 7 parts'],
        [422, { code: 'FILE_ASSEMBLY_MISMATCH' }, 'The uploaded parts do not add up to the announced file.'],
    ])('repeats the reason of a %i answer', async (status, body, text) => {
        const view = render(<FileContent action={action} coin="TBTC" client={client}
            fetchFile={async () => Response.json(body, { status })} />);
        await view.findByText(text);
        expect(view.queryByRole('link')).toBeNull();
    });

    it('aborts text reads on leaving and ignores late responses', async () => {
        let resolve;
        const fetchFile = vi.fn(() => new Promise((done) => { resolve = done; }));
        const view = render(<FileContent action={action} coin="TBTC" client={client} fetchFile={fetchFile} />);
        const signal = fetchFile.mock.calls[0][1].signal;
        view.unmount();
        expect(signal.aborted).toBe(true);
        resolve(response('late'));
        await Promise.resolve();
    });

    it('clears old content when the action changes', async () => {
        const fetchFile = vi.fn(async () => response('old file'));
        const view = render(<FileContent action={action} coin="TBTC" client={client} fetchFile={fetchFile} />);
        await view.findByText('old file');
        view.rerender(<FileContent action={{ ...action, status: 'invalid' }} coin="TBTC" client={client} fetchFile={fetchFile} />);
        expect(view.queryByText('old file')).toBeNull();
        expect(fetchFile).toHaveBeenCalledTimes(1);
    });

    it('never shows a late answer of the file before', async () => {
        const answers = {};
        const fetchFile = vi.fn((url, { signal }) => new Promise((resolve) => { answers[url] = { resolve, signal }; }));
        const next = '/TBTC/api/file/774/raw';
        const view = render(<FileContent action={action} coin="TBTC" client={client} fetchFile={fetchFile} />);
        view.rerender(<FileContent action={{ ...action, action_index: 774, name: 'next.txt' }} coin="TBTC" client={client} fetchFile={fetchFile} />);
        expect(answers[path].signal.aborted).toBe(true);
        answers[next].resolve(response('second file'));
        await view.findByText('second file');
        await act(async () => { answers[path].resolve(response('first file')); });
        expect(view.container.querySelector('pre').textContent).toBe('second file');
        expect(view.getByRole('heading', { name: 'next.txt' })).toBeTruthy();
    });

    it('shows the size of a multipart file before reading it', () => {
        const view = render(<FileContent action={{ ...action, ...parts(1234567) }} coin="TBTC" client={client} fetchFile={() => new Promise(() => {})} />);
        expect(view.getByRole('status').textContent).toBe('Loading file…');
        expect(view.container.querySelector('header').textContent).toBe('note.txttext/plain · 1,234,567 bytesDownload');
    });

    it.each(['image/png', 'audio/mpeg'])('keeps the %s source when development mounts twice', async (type) => {
        const view = render(<StrictMode><FileContent action={{ ...action, type }} coin="TBTC" client={client} fetchFile={vi.fn()} /></StrictMode>);
        if (type === 'audio/mpeg') fireEvent.click(view.getByRole('button', { name: 'Play audio' }));
        expect(view.container.querySelector('img, audio').getAttribute('src')).toBe(path);
    });

    it.each([404, 500, 503, 'offline'])('offers Try again for a valid action after %s', async (status) => {
        const fetchFile = vi.fn().mockImplementationOnce(async () => {
            if (status === 'offline') throw new Error('offline');
            return new Response('', { status });
        }).mockResolvedValueOnce(response('retried'));
        const view = render(<FileContent action={action} coin="TBTC" client={client} fetchFile={fetchFile} />);
        await view.findByText('File content is unavailable right now.');
        expect(view.queryByText('File not found.')).toBeNull();
        fireEvent.click(view.getByRole('button', { name: 'Try again' }));
        await view.findByText('retried');
        expect(fetchFile).toHaveBeenCalledTimes(2);
    });

    it('leaves downloading to a plain raw link with a safe ending', async () => {
        const fetchFile = vi.fn(async () => response('<script/>'));
        const view = render(<FileContent action={{ ...action, name: `${'A'.repeat(205)}.exe.txt`, type: 'text/html' }}
            coin="TBTC" client={client} fetchFile={fetchFile} />);
        await view.findByText('<script/>');
        const link = view.getByRole('link', { name: 'Download' });
        expect(link.getAttribute('href')).toBe(path);
        expect(link.getAttribute('download')).toMatch(/…\.txt$/u);
        const event = new MouseEvent('click', { bubbles: true, cancelable: true });
        window.addEventListener('click', (click) => {
            expect(click.defaultPrevented).toBe(false);
            click.preventDefault();
        }, { once: true });
        fireEvent(link, event);
        expect(fetchFile).toHaveBeenCalledTimes(1);
        expect(view.queryByText('Preparing download…')).toBeNull();
    });

    it('drops native media sources on leaving', async () => {
        const fetchFile = vi.fn();
        const view = render(<FileContent action={{ ...action, type: 'audio/mpeg' }} coin="TBTC" client={client} fetchFile={fetchFile} />);
        fireEvent.click(view.getByRole('button', { name: 'Play audio' }));
        await waitFor(() => expect(view.container.querySelector('audio')?.getAttribute('src')).toBe(path));
        const element = view.container.querySelector('audio');
        view.unmount();
        expect(element.hasAttribute('src')).toBe(false);
        expect(HTMLMediaElement.prototype.pause).toHaveBeenCalled();
        expect(HTMLMediaElement.prototype.load).toHaveBeenCalled();
        expect(fetchFile).not.toHaveBeenCalled();
    });

    it('renders empty text files', async () => {
        const view = render(<FileContent action={action} coin="TBTC" client={client} fetchFile={async () => response('')} />);
        await view.findByText('Empty file (0 bytes)');
    });
});

describe('bounded source reads', () => {
    it('stops ignored ranges and cancels at 256 KB', async () => {
        const cancel = vi.fn();
        const stream = new ReadableStream({ pull(controller) { controller.enqueue(new Uint8Array(TEXT_LIMIT + 1).fill(65)); }, cancel });
        const fetchFile = vi.fn(async () => new Response(stream));
        const result = await loadFileContent({ type: 'text/plain' }, path, { fetchFile });
        expect(result.text).toHaveLength(TEXT_LIMIT);
        expect(result.truncated).toBe(true);
        expect(cancel).toHaveBeenCalledTimes(1);
        expect(fetchFile.mock.calls[0][1].headers.Range).toBe(`bytes=0-${TEXT_LIMIT - 1}`);
    });

    it('knows a cut file from the total of a partial answer', async () => {
        const fetchFile = async () => new Response(new Uint8Array(TEXT_LIMIT).fill(65), {
            status: 206, headers: { 'Content-Range': `bytes 0-${TEXT_LIMIT - 1}/${TEXT_LIMIT + 1}` },
        });
        const result = await loadFileContent({ type: 'text/plain' }, path, { fetchFile });
        expect(result.truncated).toBe(true);
        expect(result.size).toBe(TEXT_LIMIT + 1);
    });

    it.each([
        ['%PDF-1.4', 'application/pdf', {}],
        ['<script/>', 'text/plain', { 'X-XChain-Stored-Form': 'encrypted' }],
        ['<script/>', 'text/plain', { 'X-XChain-Stored-Form': 'compressed' }],
    ])('offers no preview of %s as %s with %j', async (text, type, headers) => {
        const result = await loadFileContent({ type }, path, { fetchFile: async () => response(text, headers) });
        expect(result.state).toBe('unsupported');
    });

    it.each(['application/json', 'text/json', 'application/example+json'])('preserves exact %s source', async (type) => {
        const text = '\uFEFF{ "n":12345678901234567890, "a":1,"a":2, "s":"\u202e" }\r\n';
        const view = render(<FileContent action={{ ...action, type }} coin="TBTC" client={client} fetchFile={async () => response(text)} />);
        await waitFor(() => expect(view.container.querySelector('pre')?.textContent).toBe(text));
    });

    it('keeps 166 KB of nested arrays without parsing or expanding', async () => {
        const depth = 3000;
        const text = '['.repeat(depth) + '0,'.repeat((166 * 1024 - depth * 2 - 2) / 2) + '0 ' + ']'.repeat(depth);
        expect(encoder.encode(text)).toHaveLength(166 * 1024);
        const parse = vi.spyOn(JSON, 'parse').mockImplementation(() => { throw new Error('Unexpected parse'); });
        const result = await loadFileContent({ type: 'application/json' }, path, { fetchFile: async () => response(text) });
        expect(result.text).toBe(text);
        expect(parse).not.toHaveBeenCalled();
    });

    it('lays a long text of two writing directions out in short blocks', async () => {
        const line = 'a\u05d0'.repeat(5000);
        const lines = `${'a\u05d0'.repeat(40)}\n`.repeat(200);
        for (const text of [line, lines]) {
            const blocks = textBlocks(text);
            expect(blocks.join('')).toBe(text);
            expect(Math.max(...blocks.map((block) => block.length))).toBeLessThanOrEqual(4096);
        }
        expect(textBlocks(lines).every((block) => block.endsWith('\n'))).toBe(true);
        expect(textBlocks('a'.repeat(9000))).toHaveLength(1);
        expect(textBlocks('a\u05d0')).toHaveLength(1);
        const view = render(<FileContent action={action} coin="TBTC" client={client} fetchFile={async () => response(line)} />);
        await waitFor(() => expect(view.container.querySelector('pre')?.textContent).toBe(line));
        expect(view.container.querySelectorAll('pre > span')).toHaveLength(3);
    });

    it('refuses controls and invalid UTF-8, sanitizes names and requires valid actions', () => {
        expect(textPreview(new Uint8Array([0xff]), 'text/plain')).toBeNull();
        expect(textPreview(encoder.encode('a\0b'), 'text/plain')).toBeNull();
        expect(textPreview(new Uint8Array([65, 0xe2, 0x82]), 'text/plain', true)).toBe('A');
        expect(downloadName('../\u202e<script>.txt')).toBe('__script_.txt');
        expect(downloadName(`${'A'.repeat(195)}.exe.txt`)).toMatch(/…\.txt$/u);
        const ending = `.${'x'.repeat(200)}`;
        expect(downloadName(`stem${ending}`)).toBe(`…${ending}`);
        expect(fileDescriptor({ ...action, status: undefined }).state).toBe('invalid');
    });
});
