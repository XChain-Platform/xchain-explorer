// Copyright © 2025–2026 Dankest, LLC
// Based on XChain Platform by Dankest, LLC – https://dankest.llc
//
// SPDX-License-Identifier: AGPL-3.0-or-later
//
// This file is part of XChain Platform. Licensed under the GNU Affero
// General Public License v3.0 or later; see LICENSE.md. A commercial
// license (without AGPL source-disclosure terms) is available -
// contact legal@dankest.llc.

import { useEffect, useRef } from 'react';
import { Info } from 'lucide-react';
import { Card } from '../../parts/Card.jsx';
import styles from '../../shell/apiPage.module.css';

function addStylesheet(href) {
    if (document.querySelector(`link[rel="stylesheet"][href="${href}"]`)) return;
    const link = document.createElement('link');
    link.rel = 'stylesheet';
    link.href = href;
    document.head.append(link);
}

function loadScript(src, globalName) {
    if (window[globalName]) return Promise.resolve();

    return new Promise((resolve, reject) => {
        let script = document.querySelector(`script[src="${src}"]`);
        const loaded = () => {
            script.dataset.loaded = 'true';
            resolve();
        };
        const failed = () => reject(new Error(`Unable to load ${src}`));

        if (script?.dataset.loaded === 'true') {
            resolve();
            return;
        }
        if (!script) {
            script = document.createElement('script');
            script.src = src;
        }
        script.addEventListener('load', loaded, { once: true });
        script.addEventListener('error', failed, { once: true });
        if (!script.isConnected) document.head.append(script);
    });
}

function showTag(ui, requestedTag, reference, lastShown) {
    if (!ui || !requestedTag) return;
    if (lastShown.current?.ui === ui && lastShown.current?.tag === requestedTag) return;
    ui?.layoutActions?.show?.(['operations-tag', requestedTag], true);
    reference?.scrollIntoView?.({ block: 'start' });
    lastShown.current = { ui, tag: requestedTag };
}

function addOperationCounts() {
    const root = document.getElementById('swagger-ui');
    for (const section of root?.querySelectorAll('.opblock-tag-section') ?? []) {
        const tag = section.querySelector('.opblock-tag');
        if (!tag || tag.querySelector('.operation-count')) continue;
        const total = section.querySelectorAll('.opblock').length;
        const count = document.createElement('span');
        count.className = 'operation-count';
        count.setAttribute('aria-label', `${total} ${total === 1 ? 'operation' : 'operations'}`);
        count.textContent = String(total);
        tag.insertBefore(count, tag.lastElementChild);
    }
}

export function ApiReference({ spec, requestedTag }) {
    const reference = useRef(null);
    const ui = useRef(null);
    const currentTag = useRef(requestedTag);
    const lastShown = useRef(null);
    currentTag.current = requestedTag;

    useEffect(() => {
        let active = true;
        let mountedUi;

        addStylesheet('/css/swagger-ui.css');
        void loadScript('/js/swagger-ui-bundle.js', 'SwaggerUIBundle')
            .then(() => loadScript(
                '/js/swagger-ui-standalone-preset.js',
                'SwaggerUIStandalonePreset',
            ))
            .then(() => {
                if (!active) return;
                const source = spec === undefined
                    ? { url: '/openapi.json' }
                    : { spec };
                mountedUi = window.SwaggerUIBundle({
                    ...source,
                    dom_id: '#swagger-ui',
                    validatorUrl: null,
                    deepLinking: true,
                    presets: [
                        window.SwaggerUIBundle.presets.apis,
                        window.SwaggerUIStandalonePreset,
                    ],
                    plugins: [window.SwaggerUIBundle.plugins.DownloadUrl],
                    layout: 'StandaloneLayout',
                    operationsSorter: 'alpha',
                    apisSorter: 'alpha',
                    filter: true,
                    docExpansion: 'list',
                    onComplete: addOperationCounts,
                });
                ui.current = mountedUi;
                window.ui = mountedUi;
                showTag(mountedUi, currentTag.current, reference.current, lastShown);
            })
            .catch((error) => console.error(error));

        return () => {
            active = false;
            if (ui.current === mountedUi) ui.current = null;
            mountedUi?.destroy?.();
        };
    }, [spec]);

    useEffect(() => {
        showTag(ui.current, requestedTag, reference.current, lastShown);
    }, [requestedTag]);

    return (
        <section id="reference" ref={reference}>
            <Card as="div" className={styles.referenceCard}>
                <header className={styles.referenceHeader}>
                    <h2>Reference</h2>
                    <small className={styles.referenceNote}>
                        <Info aria-hidden="true" className={styles.referenceIcon} />
                        Swagger UI, restyled to the explorer
                    </small>
                </header>
                <div className={styles.apiDoc}>
                    <div id="swagger-ui" />
                </div>
            </Card>
        </section>
    );
}
