// Copyright © 2025-2026 Dankest, LLC
// SPDX-License-Identifier: AGPL-3.0-or-later

import { act, cleanup, fireEvent, render, screen, waitFor, within } from '@testing-library/react';
import { TextDecoder, TextEncoder } from 'node:util';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { ActionPage } from '../../../src/pages/action/ActionPage.jsx';

const RAW = '/TBTC/api/file/773/raw';
const TEXT = 'GODJEKAF\n\n1\n\n2';
const LABELS = ['Details', 'Credits', 'Debits', 'Escrows', 'Fees', 'Proof'];
const FILE_LABELS = ['Details', 'File', ...LABELS.slice(1)];
const file = Object.freeze({
    action: 'FILE', action_format: 0, action_index: '773', block_index: '169159', name: 'GODJEKAF.txt',
    source: 'tb1q0vy8438eeqrc2tx2kk52al8j2rwmcq3nj7jwka', status: 'valid', timestamp: '1798588653',
    tx_hash: '3605e58d9ac86e5d70df051d785c00da0e38d7b52884159cb710595ef9110187', tx_index: '624',
    type: 'text/plain', fee: null,
});
const client = {
    url: (_name, { COIN, INDEX }) => `/${COIN}/api/file/${INDEX}/raw`,
    read: vi.fn(async () => ({ data: [], total: 0 })),
};
let fetchFile;

function open(action = file, search = '') {
    window.history.replaceState(null, '', `/TBTC/action/${action.action_index}${search}`);
    return render(<ActionPage coin="TBTC" index={action.action_index} client={client} now={1798600000}
        data={{ miss: false, action, credits: [], debits: [], escrows: [] }} />);
}
const tab = (name) => screen.getByRole('tab', { name });
const labels = () => screen.getAllByRole('tab').map((item) => item.textContent);
const selected = () => screen.getByRole('tab', { selected: true }).textContent;
const panel = () => screen.getByRole('tabpanel');

beforeEach(() => {
    vi.stubGlobal('TextEncoder', TextEncoder);
    vi.stubGlobal('TextDecoder', TextDecoder);
    fetchFile = vi.fn(async () => new Response(TEXT));
    vi.stubGlobal('fetch', fetchFile);
    vi.spyOn(HTMLMediaElement.prototype, 'pause').mockImplementation(() => {});
    vi.spyOn(HTMLMediaElement.prototype, 'load').mockImplementation(() => {});
});
afterEach(() => { cleanup(); vi.restoreAllMocks(); vi.unstubAllGlobals(); });

describe('File tab of a file upload', () => {
    it('opens on the unchanged details and reads no file', () => {
        open();
        expect(labels()).toEqual(FILE_LABELS);
        expect(selected()).toBe('Details');
        expect([...panel().querySelectorAll('dt')].map((item) => item.textContent))
            .toEqual(['Action format', 'Name', 'Tx index', 'Type']);
        expect(fetchFile).not.toHaveBeenCalled();
    });

    it('shows the text on a click, keeps the tab in the address and reads the file once', async () => {
        const view = open();
        fireEvent.click(tab('File'));
        await waitFor(() => expect(view.container.querySelector('pre')?.textContent).toBe(TEXT));
        expect(window.location.search).toBe('?tab=file');
        expect(tab('File').getAttribute('aria-controls')).toBe(panel().id);
        const text = view.container.querySelector('pre');
        for (const name of ['Details', 'File', 'Proof', 'File']) fireEvent.click(tab(name));
        expect(view.container.querySelector('pre')).toBe(text);
        expect(view.container.querySelectorAll('#action-panel')).toHaveLength(1);
        expect(fetchFile).toHaveBeenCalledTimes(1);
        expect(fetchFile.mock.calls[0][0]).toBe(RAW);
        fireEvent.click(tab('Details'));
        expect(within(panel()).queryByText('GODJEKAF.txt', { selector: 'h2' })).toBeNull();
        expect(within(panel()).getByText('Action format')).toBeTruthy();
    });

    it('opens from a link, and Back returns to the details', async () => {
        const view = open(file, '?tab=file');
        expect(selected()).toBe('File');
        await waitFor(() => expect(view.container.querySelector('pre')?.textContent).toBe(TEXT));
        act(() => {
            window.history.replaceState(null, '', '/TBTC/action/773');
            window.dispatchEvent(new PopStateEvent('popstate'));
        });
        expect(selected()).toBe('Details');
    });

    it('is reached with the keyboard', () => {
        open();
        tab('Details').focus();
        fireEvent.keyDown(tab('Details'), { key: 'ArrowRight' });
        expect(selected()).toBe('File');
        expect(document.activeElement).toBe(tab('File'));
    });

    it('keeps one picture element across tabs', async () => {
        open({ ...file, type: 'image/png' }, '?tab=file');
        await waitFor(() => expect(panel().querySelector('img')?.getAttribute('src')).toBe(RAW));
        const image = panel().querySelector('img');
        fireEvent.click(tab('Details'));
        fireEvent.click(tab('File'));
        expect(panel().querySelector('img')).toBe(image);
        expect(fetchFile).not.toHaveBeenCalled();
    });

    it('pauses a recording when its tab is left and keeps it', async () => {
        const view = open({ ...file, type: 'audio/mpeg' }, '?tab=file');
        fireEvent.click(screen.getByRole('button', { name: 'Play audio' }));
        await waitFor(() => expect(view.container.querySelector('audio')?.getAttribute('src')).toBe(RAW));
        const recording = view.container.querySelector('audio');
        HTMLMediaElement.prototype.pause.mockClear();
        fireEvent.click(tab('Details'));
        expect(HTMLMediaElement.prototype.pause.mock.contexts).toEqual([recording]);
        fireEvent.click(tab('File'));
        expect(view.container.querySelector('audio')).toBe(recording);
        expect(recording.getAttribute('src')).toBe(RAW);
    });

    it.each([
        [{ gate_ticker: 'PLGDOGE' }, 'Only holders of PLGDOGE can open this file. The explorer cannot decrypt it.'],
        [{ multipart: { status: 'pending', parts_received: 3, total_parts: 7 } }, 'Still being uploaded: 3 of 7 parts'],
        [{ multipart: { status: 'mismatch' } }, 'The uploaded parts do not add up to the announced file.'],
        [{ status: 'invalid: KEY_HASH (format)' }, 'File content is unavailable for an invalid action.'],
        [{ file_part: { manifest_action_index: 12 } }, 'This is one part of a file. Open the main file'],
    ])('has the same tabs for %j', (fields, text) => {
        open({ ...file, ...fields });
        expect(labels()).toEqual(FILE_LABELS);
        expect(selected()).toBe('Details');
        fireEvent.click(tab('File'));
        expect(panel().textContent).toContain(text);
        expect(fetchFile).not.toHaveBeenCalled();
    });

    it.each(['SEND', 'ISSUE', 'MESSAGE'])('is absent from a %s action, also when a link names it', (action) => {
        const view = open({ ...file, action }, '?tab=file');
        expect(labels()).toEqual(LABELS);
        expect(selected()).toBe('Details');
        expect(view.container.querySelectorAll('[role="tabpanel"], [hidden]')).toHaveLength(1);
        expect(fetchFile).not.toHaveBeenCalled();
    });
});
