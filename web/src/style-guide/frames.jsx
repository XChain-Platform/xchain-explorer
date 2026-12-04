// Copyright © 2025–2026 Dankest, LLC
// Based on XChain Platform by Dankest, LLC – https://dankest.llc
//
// SPDX-License-Identifier: AGPL-3.0-or-later
//
// This file is part of XChain Platform. Licensed under the GNU Affero
// General Public License v3.0 or later; see LICENSE.md. A commercial
// license (without AGPL source-disclosure terms) is available -
// contact legal@dankest.llc.

import {
    createContext, useContext, useEffect, useLayoutEffect, useRef, useState,
} from 'react';
import { createPortal } from 'react-dom';
import styles from './styleGuide.module.css';

export const VIEWS = {
    phone: { id: 'phone', label: 'Phone', width: 390, note: 'phone' },
    tablet: { id: 'tablet', label: 'Tablet', width: 768, note: 'tablet' },
    desktop: { id: 'desktop', label: 'Desktop', width: 1280, note: 'desktop' },
};
export const DEFAULT_VIEW = 'desktop';

export function fitScale(viewWidth, availableWidth) {
    if (!Number.isFinite(viewWidth) || viewWidth <= 0) return 1;
    if (!Number.isFinite(availableWidth) || availableWidth <= 0) return 1;
    return Math.min(1, availableWidth / viewWidth);
}

export function readViewFromUrl(search = window.location.search) {
    const view = new URLSearchParams(search).get('view');
    return view && VIEWS[view] ? view : DEFAULT_VIEW;
}

export function writeViewToUrl(view) {
    const url = new URL(window.location.href);
    if (view === DEFAULT_VIEW) url.searchParams.delete('view');
    else url.searchParams.set('view', view);
    window.history.replaceState(window.history.state, '', url);
}

export const ViewContext = createContext(DEFAULT_VIEW);
export const useView = () => useContext(ViewContext);

const FRAME_DOC = '<!doctype html><html lang="en"><head><meta charset="utf-8"></head><body></body></html>';
const CLONE_ATTR = 'data-sg-clone';
const SUPPRESS_INITIAL_FOCUS_ATTR = 'data-xc-suppress-initial-focus';

function syncStyles(doc) {
    for (const node of [...doc.head.querySelectorAll(`[${CLONE_ATTR}]`)]) node.remove();
    for (const node of document.head.querySelectorAll('style, link[rel="stylesheet"]')) {
        const clone = node.cloneNode(true);
        clone.setAttribute(CLONE_ATTR, '');
        doc.head.appendChild(clone);
    }
}

function containFrameFocus(win) {
    const root = win.document.documentElement;
    root.setAttribute(SUPPRESS_INITIAL_FOCUS_ATTR, '');
    const enableFocus = () => root.removeAttribute(SUPPRESS_INITIAL_FOCUS_ATTR);
    win.addEventListener('pointerdown', enableFocus, { capture: true, once: true });
    win.addEventListener('keydown', enableFocus, { capture: true, once: true });

    const proto = win.HTMLElement.prototype;
    const focus = proto.focus;
    proto.focus = function focusWithoutScroll(options) {
        if (root.hasAttribute(SUPPRESS_INITIAL_FOCUS_ATTR)) return undefined;
        return focus.call(this, { ...(options || {}), preventScroll: true });
    };
}

function portraitFloor(width) {
    return width <= 480 ? Math.floor(width / 1.4) + 1 : 0;
}

export function ViewportFrame({
    width,
    minHeight: requestedMinHeight = 0,
    padded = true,
    title,
    theme,
    scale = 1,
    onHeightChange,
    children,
}) {
    const ref = useRef(/** @type {HTMLIFrameElement | null} */ (null));
    const [body, setBody] = useState(/** @type {HTMLElement | null} */ (null));
    const minHeight = Math.max(requestedMinHeight, portraitFloor(width));
    const [height, setHeight] = useState(Math.max(minHeight, 120));

    useLayoutEffect(() => {
        onHeightChange?.(height);
    }, [height, onHeightChange]);

    useEffect(() => {
        const iframe = ref.current;
        if (!iframe) return undefined;
        let observer = null;
        let resize = null;
        let frameId = 0;
        const setup = () => {
            const doc = iframe.contentDocument;
            if (!doc || doc.URL !== 'about:srcdoc' || !doc.body || doc.body.dataset.sgReady) return;
            doc.body.dataset.sgReady = '1';
            doc.documentElement.dataset.xcTheme = theme
                || document.documentElement.dataset.xcTheme
                || 'light';
            containFrameFocus(iframe.contentWindow);
            syncStyles(doc);
            doc.documentElement.style.setProperty('--xc-screen-h', 'auto');
            doc.documentElement.style.overflow = 'hidden';
            Object.assign(doc.body.style, {
                margin: '0',
                display: 'flow-root',
                padding: padded ? '12px' : '0',
                lineHeight: 'normal',
                fontSize: 'var(--xc-text-md)',
            });
            observer = new MutationObserver(() => {
                cancelAnimationFrame(frameId);
                frameId = requestAnimationFrame(() => syncStyles(doc));
            });
            observer.observe(document.head, { childList: true, subtree: true, characterData: true });
            const measure = () => setHeight(Math.max(
                minHeight,
                Math.ceil(doc.body.getBoundingClientRect().height),
            ));
            resize = new iframe.contentWindow.ResizeObserver(measure);
            resize.observe(doc.body);
            measure();
            setBody(doc.body);
        };
        iframe.addEventListener('load', setup);
        const current = iframe.contentDocument;
        if (current?.URL === 'about:srcdoc' && current.readyState === 'complete') setup();
        return () => {
            iframe.removeEventListener('load', setup);
            observer?.disconnect();
            resize?.disconnect();
            cancelAnimationFrame(frameId);
        };
    }, [minHeight, padded, theme]);

    return (
        <>
            <iframe
                ref={ref}
                className={styles.frame}
                title={title}
                srcDoc={FRAME_DOC}
                sandbox="allow-same-origin"
                referrerPolicy="no-referrer"
                width={width}
                style={{
                    width: `${width}px`,
                    height: `${height}px`,
                    transform: scale < 1 ? `scale(${scale})` : undefined,
                }}
            />
            {body ? createPortal(children, body) : null}
        </>
    );
}

function FittedViewportFrame({
    view, minHeight = 0, padded, title, caption = false, children,
}) {
    const wrapRef = useRef(/** @type {HTMLDivElement | null} */ (null));
    const [availableWidth, setAvailableWidth] = useState(0);
    const [frameHeight, setFrameHeight] = useState(Math.max(
        minHeight,
        portraitFloor(view.width),
        120,
    ));
    const scale = fitScale(view.width, availableWidth);

    useLayoutEffect(() => {
        const wrapper = wrapRef.current;
        if (!wrapper) return undefined;
        const measure = (width) => setAvailableWidth(width);
        measure(wrapper.getBoundingClientRect().width);

        const ResizeObserverClass = wrapper.ownerDocument.defaultView?.ResizeObserver;
        if (!ResizeObserverClass) return undefined;
        const observer = new ResizeObserverClass((entries) => {
            const entry = entries[0];
            if (entry) measure(entry.contentRect.width);
        });
        observer.observe(wrapper);
        return () => observer.disconnect();
    }, []);

    const Label = caption ? 'figcaption' : 'p';
    const scaledLabel = scale < 1 ? ` · shown at ${Math.round(scale * 100)}%` : '';

    return (
        <>
            <Label className={styles.frameLabel}>
                {view.label} · {view.width}px {view.note}{scaledLabel}
            </Label>
            <div
                ref={wrapRef}
                className={styles.frameScroll}
                style={{ height: `${frameHeight * scale}px` }}
            >
                <ViewportFrame
                    width={view.width}
                    minHeight={minHeight}
                    padded={padded}
                    title={title}
                    scale={scale}
                    onHeightChange={setFrameHeight}
                >
                    {children}
                </ViewportFrame>
            </div>
        </>
    );
}

export function ViewFrame({ minHeight, padded, title, children }) {
    const view = VIEWS[useView()];
    return (
        <div className={styles.frameWrap}>
            <FittedViewportFrame
                view={view}
                minHeight={minHeight}
                padded={padded}
                title={`${title || 'Example'}, ${view.label} ${view.width}px`}
            >
                {children}
            </FittedViewportFrame>
        </div>
    );
}

export function WidthTriptych({ render, minHeight, padded = false, title }) {
    return (
        <div className={styles.triptych}>
            {Object.values(VIEWS).map((view) => (
                <figure key={view.id} className={styles.triptychCell}>
                    <FittedViewportFrame
                        view={view}
                        minHeight={minHeight}
                        padded={padded}
                        title={`${title}, ${view.label} ${view.width}px`}
                        caption
                    >
                        {render(view)}
                    </FittedViewportFrame>
                </figure>
            ))}
        </div>
    );
}

export function useViewState() {
    const [view, setView] = useState(() => readViewFromUrl());
    useLayoutEffect(() => {
        const onPop = () => setView(readViewFromUrl());
        window.addEventListener('popstate', onPop);
        return () => window.removeEventListener('popstate', onPop);
    }, []);
    const choose = (next) => {
        setView(next);
        writeViewToUrl(next);
    };
    return [view, choose];
}
