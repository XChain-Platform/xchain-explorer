// Copyright © 2025-2026 Dankest, LLC
// SPDX-License-Identifier: AGPL-3.0-or-later

import { useEffect, useMemo, useRef, useState } from 'react';
import { Download, FileText, Play, RefreshCw } from 'lucide-react';
import { apiClient } from '../../api/client.js';
import { EllipsisText } from '../../parts/EllipsisText.jsx';
import { Panel } from '../../parts/Panel.jsx';
import partStyles from '../../parts/parts.module.css';
import { fileDescriptor, mediaKind, textBlocks } from './fileContent.js';
import { JsonText } from './JsonText.jsx';
import { jsonLines } from './jsonLines.js';
import { explainMediaFailure, loadFileContent } from './loadFileContent.js';
import styles from './fileContent.module.css';

const defaultFetch = (...args) => globalThis.fetch(...args);

// Follows one FILE action's content from the action read to what can be shown.
function useFileContent({ action, coin, client, fetchFile }) {
    const descriptor = useMemo(() => fileDescriptor(action), [action]);
    let url = null;
    if (descriptor.state === 'ready' || descriptor.state === 'gated') {
        try { url = client.url('fileRaw', { COIN: coin, INDEX: descriptor.index }); } catch { /* Invalid route. */ }
    }
    let manifestUrl = null;
    if (descriptor.state === 'part' && descriptor.manifest !== null) {
        try {
            const raw = client.url('fileRaw', { COIN: coin, INDEX: descriptor.manifest });
            manifestUrl = raw.replace(/\/api\/file\/([^/]+)\/raw$/, '/action/$1');
        } catch { /* Invalid route. */ }
    }
    const kind = mediaKind(descriptor.type);
    const key = JSON.stringify([url, descriptor.state, descriptor.type, descriptor.size]);
    const [choice, setChoice] = useState(null);
    const consent = choice?.key === key && choice.consent;
    const revision = choice?.key === key ? choice.revision : 0;
    const waiting = kind === 'audio' || kind === 'video'
        ? 'play' : kind === 'image' && descriptor.large ? 'deferred' : null;
    const initial = ['ready', 'gated'].includes(descriptor.state) && !url ? 'invalid'
        : descriptor.state !== 'ready' ? descriptor.state
            : waiting && !consent ? waiting : kind ?? 'loading';
    const requestKey = JSON.stringify([key, consent, revision]);
    const [resource, setResource] = useState(null);

    useEffect(() => {
        if (initial !== 'loading') return undefined;
        const controller = new AbortController();
        loadFileContent({ type: descriptor.type }, url, {
            signal: controller.signal, fetchFile,
        }).then((result) => {
            if (!controller.signal.aborted) setResource({ key: requestKey, result });
        }).catch(() => {
            if (!controller.signal.aborted) setResource({ key: requestKey, result: { state: 'error' } });
        });
        return () => controller.abort();
    }, [requestKey, initial, url, descriptor.type, fetchFile]);

    const result = resource?.key === requestKey ? resource.result : { state: initial };
    return {
        ...descriptor, ...result, size: result.size ?? descriptor.size,
        url, manifestUrl,
        // A media element reports no reason, so one small read tells a refusal from a bad file.
        fail: () => {
            setResource({ key: requestKey, result: { state: 'loading' } });
            explainMediaFailure(url, fetchFile).then((reason) => setResource((current) => (
                current?.key === requestKey ? { key: requestKey, result: reason } : current
            )));
        },
        load: () => setChoice({ key, consent: true, revision: (revision || 0) + 1 }),
        retry: () => setChoice({ key, consent: Boolean(consent), revision: (revision || 0) + 1 }),
    };
}

const NO_DOWNLOAD = Object.freeze(['invalid', 'incomplete', 'mismatch', 'part', 'absent']);
const BUTTON = `${partStyles.viewButton} ${styles.button}`;

function FileHead({ file }) {
    if (!file.name) return null;
    const size = file.size === null ? null
        : `${file.size.toLocaleString('en-US')} ${file.size === 1 ? 'byte' : 'bytes'}`;
    return (
        <header className={styles.head}>
            <span className={styles.name}>
                <FileText size={16} aria-hidden="true" />
                <EllipsisText as="h2" className={partStyles.cardTitle}>{file.name}</EllipsisText>
            </span>
            <EllipsisText className={styles.meta}>
                {[file.typeLabel, size].filter(Boolean).join(' · ')}
            </EllipsisText>
            {file.url && !NO_DOWNLOAD.includes(file.state) ? (
                <a className={BUTTON} href={file.url} download={file.filename}>
                    <Download size={16} aria-hidden="true" />
                    {file.token ? 'Download encrypted file' : 'Download'}
                </a>
            ) : null}
        </header>
    );
}

function FileMedia({ file, hidden, as: Element }) {
    const ref = useRef(null);
    const playback = Element !== 'img';
    useEffect(() => {
        const element = ref.current;
        // Development mounts twice, and the first unmount drops the source.
        if (!element.hasAttribute('src')) element.setAttribute('src', file.url);
        return () => {
            if (playback) element.pause();
            element.removeAttribute('src');
            if (playback) element.load();
        };
    }, [playback, file.url]);
    // A recording stops when its tab is left and keeps its position.
    useEffect(() => {
        if (hidden && playback) ref.current.pause();
    }, [hidden, playback]);
    return <Element ref={ref} className={styles.media} src={file.url} onError={file.fail}
        {...(playback ? { controls: true, autoPlay: true, preload: 'none',
            playsInline: Element === 'video' || undefined, 'aria-label': file.title || file.name }
            : { alt: file.title || file.name })} />;
}

function TextContent({ text, truncated }) {
    const lines = useMemo(() => (truncated ? null : jsonLines(text)), [text, truncated]);
    const blocks = useMemo(() => textBlocks(text), [text]);
    return lines ? <JsonText lines={lines} /> : (
        <pre className={styles.text} dir="auto" tabIndex={0}>
            {blocks.length === 1 ? text : blocks.map((block, index) => <span key={index}>{block}</span>)}
        </pre>
    );
}

function FilePreview({ file, hidden }) {
    switch (file.state) {
        case 'invalid': return <p>File content is unavailable for an invalid action.</p>;
        case 'loading': return <p role="status">Loading file…</p>;
        case 'empty': return <p>Empty file (0 bytes)</p>;
        case 'incomplete': return <p>Still being uploaded: {file.received} of {file.total} parts</p>;
        case 'mismatch': return <p>The uploaded parts do not add up to the announced file.</p>;
        case 'part': return <p>This is one part of a file. {file.manifestUrl
            ? <a href={file.manifestUrl}>Open the main file</a> : 'Its main file is not indexed yet.'}</p>;
        case 'gated': return <p>{file.minimum
            ? <>Only holders with at least {file.minimum} {file.token} can open this file.</>
            : <>Only holders of {file.token} can open this file.</>} The explorer cannot decrypt it.</p>;
        case 'absent': return <p>This file was published without any content. Only its details are on the blockchain.</p>;
        case 'error': return <div role="alert"><p>File content is unavailable right now.</p>
            <button type="button" className={BUTTON} onClick={file.retry}>
                <RefreshCw size={16} aria-hidden="true" />Try again
            </button></div>;
        case 'deferred': return <button type="button" className={BUTTON} onClick={file.load}>Load image</button>;
        case 'play': return <button type="button" className={BUTTON} onClick={file.load}>
            <Play size={16} aria-hidden="true" />{mediaKind(file.type) === 'audio' ? 'Play audio' : 'Play video'}
        </button>;
        case 'text': return <div>
            {file.truncated ? <p>Showing the first 256 KB</p> : null}
            <TextContent text={file.text} truncated={file.truncated} />
        </div>;
        case 'image': return <FileMedia key={`image:${file.url}`} as="img" file={file} hidden={hidden} />;
        case 'audio': return <FileMedia key={`audio:${file.url}`} as="audio" file={file} hidden={hidden} />;
        case 'video': return <FileMedia key={`video:${file.url}`} as="video" file={file} hidden={hidden} />;
        default: return <p>No preview for this file</p>;
    }
}

// The File tab of a FILE action. While `hidden` it stays mounted, so coming
// back to the tab neither reads the file again nor loses a recording's place.
export function FileContent({
    action, coin, client = apiClient, fetchFile = defaultFetch, hidden = false,
}) {
    const file = useFileContent({ action, coin, client, fetchFile });
    return (
        <Panel id={hidden ? undefined : 'action-panel'} labelledBy="action-tabs" className={styles.file} hidden={hidden}>
            <FileHead file={file} />
            <FilePreview file={file} hidden={hidden} />
        </Panel>
    );
}
