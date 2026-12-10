// Copyright © 2025–2026 Dankest, LLC
// Based on XChain Platform by Dankest, LLC – https://dankest.llc
//
// SPDX-License-Identifier: AGPL-3.0-or-later
//
// This file is part of XChain Platform. Licensed under the GNU Affero
// General Public License v3.0 or later; see LICENSE.md. A commercial
// license (without AGPL source-disclosure terms) is available -
// contact legal@dankest.llc.

import { cleanup, render, screen, waitFor } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { ApiReference } from '../../../src/pages/api/ApiReference.jsx';
import styles from '../../../src/shell/apiPage.module.css';

let destroy;
let layoutActions;
let scrollIntoView;

beforeEach(() => {
    destroy = vi.fn();
    layoutActions = { show: vi.fn() };
    scrollIntoView = vi.fn();
    Object.defineProperty(Element.prototype, 'scrollIntoView', {
        configurable: true,
        value: scrollIntoView,
    });
    window.SwaggerUIBundle = Object.assign(
        vi.fn(() => ({ destroy, layoutActions })),
        {
            presets: { apis: 'apis-preset' },
            plugins: { DownloadUrl: 'download-plugin' },
        },
    );
    window.SwaggerUIStandalonePreset = 'standalone-preset';
});

afterEach(() => {
    cleanup();
    document.head.querySelector('link[href="/css/swagger-ui.css"]')?.remove();
    delete Element.prototype.scrollIntoView;
    delete window.SwaggerUIBundle;
    delete window.SwaggerUIStandalonePreset;
    delete window.ui;
});

describe('ApiReference', () => {
    it('renders the reference card and Swagger wrapper', () => {
        const { container } = render(<ApiReference />);
        const reference = container.querySelector('section#reference');
        const swagger = reference.querySelector('#swagger-ui');

        expect(screen.getByRole('heading', { name: 'Reference' })).toBeTruthy();
        expect(screen.getByText('Swagger UI, restyled to the explorer')).toBeTruthy();
        expect(swagger.parentElement.classList).toContain(styles.apiDoc);
    });

    it('passes the supplied spec and explorer display options to Swagger', async () => {
        const spec = { openapi: '3.0.0', paths: {} };
        render(<ApiReference spec={spec} />);

        await waitFor(() => expect(window.SwaggerUIBundle).toHaveBeenCalledWith(
            expect.objectContaining({
                spec,
                filter: true,
                docExpansion: 'list',
                deepLinking: true,
                operationsSorter: 'alpha',
                tagsSorter: 'alpha',
            }),
        ));
        expect(window.SwaggerUIBundle.mock.calls[0][0]).not.toHaveProperty('url');
    });

    it('uses the OpenAPI URL when no spec is supplied', async () => {
        render(<ApiReference />);

        await waitFor(() => expect(window.SwaggerUIBundle).toHaveBeenCalledWith(
            expect.objectContaining({ url: '/openapi.json' }),
        ));
    });

    it('adds each tag operation count when Swagger finishes rendering', async () => {
        const { container } = render(<ApiReference />);

        await waitFor(() => expect(window.SwaggerUIBundle).toHaveBeenCalledOnce());
        container.querySelector('#swagger-ui').innerHTML = `
            <div class="opblock-tag-section">
                <h3 class="opblock-tag"><span>Core</span><button type="button">Open</button></h3>
                <div class="opblock"></div>
                <div class="opblock"></div>
            </div>
        `;
        window.SwaggerUIBundle.mock.calls[0][0].onComplete();

        expect(screen.getByLabelText('2 operations').textContent).toBe('2');
    });

    it('expands a requested tag and follows tag changes', async () => {
        const view = render(<ApiReference requestedTag="Core" />);

        await waitFor(() => expect(layoutActions.show).toHaveBeenCalledWith(
            ['operations-tag', 'Core'],
            true,
        ));
        expect(scrollIntoView).toHaveBeenCalledWith({ block: 'start' });

        view.rerender(<ApiReference requestedTag="Tokens" />);

        expect(layoutActions.show).toHaveBeenLastCalledWith(
            ['operations-tag', 'Tokens'],
            true,
        );
        expect(scrollIntoView).toHaveBeenCalledTimes(2);
    });
});
