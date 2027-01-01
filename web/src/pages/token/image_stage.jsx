// Copyright © 2025-2026 Dankest, LLC
// SPDX-License-Identifier: AGPL-3.0-or-later

import { useEffect, useLayoutEffect, useRef, useState } from 'react';
import { Button, Spinner } from '@xchain-wallet/core/ui/Button.jsx';
import { MaximizeIcon, XIcon } from '@xchain-wallet/core/ui/icons/index.jsx';
import { EllipsisText } from '../../parts/EllipsisText.jsx';
import { mediaLabel } from '../../tis/tisFields.js';
import styles from './stage.module.css';

function useArtworkStatus(imageRef) {
    const [status, setStatus] = useState('loading');
    useEffect(() => {
        const image = imageRef.current;
        // Cached images can complete before React attaches their load handlers.
        if (image?.complete) setStatus(image.naturalWidth > 0 ? 'ready' : 'error');
    }, [imageRef]);
    return [status, setStatus];
}

function useArtworkLoading(imageRef, status) {
    const [visible, setVisible] = useState(false);
    const [partial, setPartial] = useState(false);
    useEffect(() => {
        if (status !== 'loading') return;
        const measure = () => {
            const image = imageRef.current;
            setPartial(Boolean(image?.naturalWidth && image?.naturalHeight));
        };
        measure();
        const delay = setTimeout(() => setVisible(true), 200);
        // Intrinsic dimensions may arrive without a load event or a box resize.
        const dimensions = setInterval(measure, 100);
        return () => {
            clearTimeout(delay);
            clearInterval(dimensions);
        };
    }, [imageRef, status]);
    return { visible: visible && status === 'loading', partial };
}

function ArtworkLoading({ loading }) {
    return loading.visible ? (
        <Spinner className={styles.artworkLoading} size="sm" label="Loading artwork"
            data-compact={loading.partial} />
    ) : null;
}

function ArtworkOriginal({ source, label, onError, closeView }) {
    const imageRef = useRef(null);
    const areaRef = useRef(null);
    const [status, setStatus] = useArtworkStatus(imageRef);
    const loading = useArtworkLoading(imageRef, status);
    const size = useArtworkSize(areaRef, imageRef, status, loading.partial, true);
    useEffect(() => { if (status === 'error') onError(); }, [status, onError]);
    const closeOutside = (event) => {
        const bounds = imageRef.current?.getBoundingClientRect();
        const outside = bounds?.width > 0 && bounds.height > 0
            && (event.clientX < bounds.left || event.clientX >= bounds.left + bounds.width
                || event.clientY < bounds.top || event.clientY >= bounds.top + bounds.height);
        if (event.target === event.currentTarget || outside) closeView();
    };
    return (
        <div ref={areaRef} className={styles.artworkViewport} onClick={closeOutside}>
            <img ref={imageRef} src={source} alt={label}
                style={size.known ? { width: size.width, height: size.height }
                    : { width: 'auto', height: 'auto', pointerEvents: 'none' }}
                aria-busy={status === 'loading'}
                onLoad={() => setStatus('ready')} onError={() => setStatus('error')} />
            <ArtworkLoading loading={loading} />
        </div>
    );
}

function stopArtworkScroll(event) {
    if (event.type === 'wheel' && event.ctrlKey) return;
    if (event.type === 'touchmove' && (event.touches.length > 1 || window.visualViewport?.scale > 1)) return;
    if (event.type === 'keydown') {
        if (event.metaKey || event.ctrlKey || event.altKey) return;
        if (event.key === ' ' && event.target.closest?.('button')) return;
        if (!['ArrowUp', 'ArrowDown', 'ArrowLeft', 'ArrowRight', 'PageUp', 'PageDown', 'Home', 'End', ' '].includes(event.key)) return;
    }
    event.preventDefault();
    event.stopPropagation();
}

function ArtworkDialog({ open, original, source, label, imageRef, onClose }) {
    const dialogRef = useRef(null);
    const [failedOriginal, setFailedOriginal] = useState(false);
    const displayed = failedOriginal ? source : original;
    useLayoutEffect(() => {
        const dialog = dialogRef.current;
        if (!open || typeof dialog?.showModal !== 'function') return;
        const events = ['wheel', 'touchmove'];
        for (const type of events) dialog.addEventListener(type, stopArtworkScroll, { passive: false });
        window.addEventListener('keydown', stopArtworkScroll, true);
        dialog.showModal();
        return () => {
            for (const type of events) dialog.removeEventListener(type, stopArtworkScroll);
            window.removeEventListener('keydown', stopArtworkScroll, true);
            if (dialog.open) dialog.close();
        };
    }, [open]);
    const closeView = () => {
        const position = { left: window.scrollX, top: window.scrollY, behavior: 'instant' };
        dialogRef.current?.close();
        imageRef.current?.focus({ preventScroll: true });
        if (window.scrollX !== position.left || window.scrollY !== position.top) window.scrollTo(position);
    };

    return (
        <dialog ref={dialogRef} className={styles.artworkDialog} aria-label="Artwork fullscreen"
            onCancel={(event) => { event.preventDefault(); closeView(); }}
            onClose={onClose}
            onClick={(event) => { if (event.target === event.currentTarget) closeView(); }}>
            {open ? (
                <>
                    <div className={styles.artworkToolbar}
                        onClick={(event) => { if (event.target === event.currentTarget) closeView(); }}>
                        <a href={displayed} target="_blank" rel="noopener noreferrer">Open original</a>
                        <Button variant="secondary" size="sm" icon={<XIcon />} aria-label="Close artwork" onClick={closeView} />
                    </div>
                    <ArtworkOriginal key={displayed} source={displayed} label={label}
                        onError={() => setFailedOriginal(true)} closeView={closeView} />
                </>
            ) : null}
        </dialog>
    );
}

function artworkCanvas(image) {
    const width = image.naturalWidth;
    const height = image.naturalHeight;
    if (!width || !height) return { width: 300, height: 150, fixed: true };
    const saved = image.style.cssText;
    // A ratio-less SVG keeps its default height when its width changes, even in WebKit.
    Object.assign(image.style, { width: `${width / 2}px`, height: 'auto', maxWidth: 'none', maxHeight: 'none', flex: 'none' });
    const measured = image.getBoundingClientRect().height;
    image.style.cssText = saved;
    return measured > 0 && Math.abs(measured - height / 2) > 1
        ? { width: 300, height: 150, fixed: true } : { width, height, fixed: false };
}

function useArtworkSize(areaRef, imageRef, status, partial, fit = false) {
    const canvas = useRef(null);
    const [size, setSize] = useState({ width: undefined, height: undefined, known: false });
    useLayoutEffect(() => {
        const image = imageRef.current;
        const area = areaRef.current;
        if (!image || !area) return;
        const measure = () => {
            if ((!image.naturalWidth || !image.naturalHeight) && status === 'loading') return;
            const bounds = area.getBoundingClientRect();
            const available = bounds.width || area.clientWidth;
            if (!available) return;
            canvas.current ??= artworkCanvas(image);
            const ratio = canvas.current.width / canvas.current.height;
            const cap = parseFloat(window.getComputedStyle(image).maxHeight);
            const limit = fit ? bounds.height || area.clientHeight : Number.isFinite(cap) ? cap : Infinity;
            const width = Math.min(available, limit * ratio, canvas.current.fixed ? canvas.current.width : Infinity);
            const height = width / ratio;
            setSize((previous) => previous.width === width && previous.height === height ? previous : { width, height, known: true });
        };
        measure();
        const observer = typeof ResizeObserver === 'function' ? new ResizeObserver(measure) : null;
        observer?.observe(area);
        observer?.observe(image);
        window.addEventListener('resize', measure);
        return () => {
            observer?.disconnect();
            window.removeEventListener('resize', measure);
        };
    }, [areaRef, imageRef, status, partial, fit]);
    return size;
}

function ArtworkImage({ imageRef, source, label, status, setStatus, modal, openView, sized }) {
    const interactive = modal && status !== 'error';

    return (
        <img ref={imageRef} className={styles.artworkImage} src={source} alt={label}
            style={sized ? { width: '100%', height: '100%' } : undefined}
            aria-busy={status === 'loading'}
            role={interactive ? 'button' : undefined}
            aria-label={interactive ? 'View artwork fullscreen' : undefined}
            aria-haspopup={interactive ? 'dialog' : undefined}
            tabIndex={interactive ? 0 : undefined}
            onLoad={() => setStatus('ready')} onError={() => setStatus('error')}
            onClick={modal ? openView : undefined}
            onKeyDown={modal ? (event) => {
                if (event.key === 'Enter' || event.key === ' ') {
                    event.preventDefault();
                    openView();
                }
            } : undefined}
        />
    );
}

function Artwork({ item, source, original }) {
    const [open, setOpen] = useState(false);
    const imageRef = useRef(null);
    const areaRef = useRef(null);
    const [status, setStatus] = useArtworkStatus(imageRef);
    const loading = useArtworkLoading(imageRef, status);
    const size = useArtworkSize(areaRef, imageRef, status, loading.partial);
    const modal = typeof HTMLDialogElement !== 'undefined'
        && typeof HTMLDialogElement.prototype.showModal === 'function'
        && typeof HTMLDialogElement.prototype.close === 'function';
    const label = mediaLabel(item);
    const openView = () => { if (status !== 'error') setOpen(true); };
    const closeView = () => setOpen(false);
    if (status === 'error') return <EllipsisText as="p">{label}</EllipsisText>;
    const image = <ArtworkImage imageRef={imageRef} source={source} label={label}
        status={status} setStatus={setStatus} modal={modal} openView={openView} sized={size.known} />;

    return (
        <div ref={areaRef} className={styles.artwork} data-loading={status === 'loading'}>
            <div className={styles.artworkFrame} style={{ width: size.width, height: size.height }}
                data-pending={!size.known && status === 'loading'}
                onClick={modal ? (event) => { if (event.target === event.currentTarget) openView(); } : undefined}>
                {modal ? image : (
                    <a className={styles.artworkLink} href={original} target="_blank" rel="noopener noreferrer">{image}</a>
                )}
                {modal ? (
                    <Button className={styles.fullscreenButton} variant="secondary" size="sm"
                        icon={<MaximizeIcon />} aria-label="View artwork fullscreen" onClick={openView} />
                ) : null}
                <ArtworkLoading loading={loading} />
            </div>
            {modal ? <ArtworkDialog open={open} original={original} source={source} label={label}
                imageRef={imageRef} onClose={closeView} /> : null}
        </div>
    );
}

export function ImageStage({ tis, item, source, original }) {
    const [revision, setRevision] = useState({ tis, source, original, key: 0 });
    if (revision.tis !== tis || revision.source !== source || revision.original !== original) {
        // Reset before committing so a changed original cannot load into an open viewer.
        setRevision({ tis, source, original, key: revision.key + 1 });
    }
    return <Artwork key={revision.key} item={item} source={source} original={original} />;
}
