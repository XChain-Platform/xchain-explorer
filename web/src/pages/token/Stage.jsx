/*********************************************************************
 *
 * Copyright © 2025-2026 Dankest, LLC
 * Based on XChain Platform by Dankest, LLC - https://dankest.llc
 *
 * SPDX-License-Identifier: AGPL-3.0-or-later
 *
 * This file is part of XChain Platform. Licensed under the GNU Affero
 * General Public License v3.0 or later; see LICENSE.md. A commercial
 * license (without AGPL source-disclosure terms) is available -
 * contact legal@dankest.llc.
 *
 **********************************************************************/

import { useCallback, useEffect, useRef, useState } from 'react';
import { Button } from '@xchain-wallet/core/ui/Button.jsx';

import { Card } from '../../parts/Card.jsx';
import { EllipsisText } from '../../parts/EllipsisText.jsx';
import { usePreference } from '../../shell/preferences.js';
import { safeUrl } from '../../tis/safeUrl.js';
import { mediaLabel, tisEntries, tisListNotice } from '../../tis/tisFields.js';
import {
    FRAME_SANDBOX,
    buildSandboxedContentDoc,
    customContentHeightToApply,
    heightFromMessage,
} from '../../tis/sandboxDoc.js';
import { StagePlaceholder } from './EmptyOverview.jsx';
import { pickStage } from './stagePick.js';
import { ImageStage } from './image_stage.jsx';
import styles from './stage.module.css';

function StageHeading(props) {
    return <EllipsisText as="h2" {...props} />;
}

function itemLabel(item) {
    return mediaLabel(item);
}

function SandboxedFrame({ source }) {
    const frameRef = useRef(null);
    const heightState = useRef({ height: null, applied: 0 });

    useEffect(() => {
        const frame = frameRef.current;
        const onMessage = (event) => {
            const reported = heightFromMessage(event, frame?.contentWindow);
            const height = customContentHeightToApply(heightState.current, reported);
            if (height !== null && frame) frame.style.height = `${height}px`;
        };
        window.addEventListener('message', onMessage);
        return () => window.removeEventListener('message', onMessage);
    }, []);

    return (
        <iframe
            ref={frameRef}
            title="Interactive content"
            sandbox={FRAME_SANDBOX}
            src={source.src}
            srcDoc={source.srcdoc}
        />
    );
}

function MediaOff({ poster, isFilePath }) {
    const posterUrl = safeUrl(poster?.data, isFilePath);

    return (
        <div className={styles['p-stage-frame']}>
            {posterUrl ? (
                <img className={styles['p-stage-poster']} src={posterUrl} alt="" />
            ) : null}
            <div className={styles['p-stage-action']}>
                <p style={{ color: 'var(--xc-text-muted)' }}>
                    Token media is off in Settings
                </p>
            </div>
        </div>
    );
}

function HtmlStage({ item, poster, isFilePath, readText, media }) {
    const [loadState, setLoadState] = useState({ status: 'idle', source: null });
    const didAutoLoad = useRef(false);
    const posterUrl = safeUrl(poster?.data, isFilePath);

    const loadContent = useCallback(async () => {
        setLoadState({ status: 'loading', source: null });
        const value = item?.html ?? item?.data;
        const url = safeUrl(value, isFilePath);
        if (url?.startsWith('https:')) {
            setLoadState({ status: 'ready', source: { src: url } });
            return;
        }
        if (url) {
            try {
                const html = await readText(url);
                setLoadState({
                    status: 'ready',
                    source: { srcdoc: buildSandboxedContentDoc(html) },
                });
            } catch {
                setLoadState({ status: 'error', source: null });
            }
            return;
        }
        if (typeof item?.html === 'string') {
            setLoadState({
                status: 'ready',
                source: { srcdoc: buildSandboxedContentDoc(item.html) },
            });
            return;
        }
        setLoadState({ status: 'refused', source: null });
    }, [isFilePath, item, readText]);

    useEffect(() => {
        if (media === 'always' && !didAutoLoad.current) {
            didAutoLoad.current = true;
            void loadContent();
        }
    }, [loadContent, media]);

    if (media === 'never') return <MediaOff poster={poster} isFilePath={isFilePath} />;

    if (loadState.status === 'ready') {
        return <div className={styles['p-stage-frame']}><SandboxedFrame source={loadState.source} /></div>;
    }
    if (loadState.status === 'error') return <p>Interactive content could not be loaded</p>;
    if (loadState.status === 'refused') return <EllipsisText as="p">{itemLabel(item)}</EllipsisText>;
    if (media === 'always') {
        return (
            <div className={styles['p-stage-frame']}>
                {posterUrl ? (
                    <img className={styles['p-stage-poster']} src={posterUrl} alt="" />
                ) : null}
            </div>
        );
    }

    return (
        <div className={styles['p-stage-frame']}>
            {posterUrl ? (
                <img className={styles['p-stage-poster']} src={posterUrl} alt="" />
            ) : null}
            <div className={styles['p-stage-action']}>
                <Button
                    className={styles['s-btn']}
                    icon={null}
                    onClick={loadContent}
                    disabled={loadState.status === 'loading'}
                >
                    Load interactive content
                </Button>
                <span>Runs in a locked-down frame</span>
            </div>
        </div>
    );
}

function originalImageUrl(tis, source, isFilePath) {
    const images = tisEntries(tis?.images).filter((image) => !image.locked);
    for (const type of ['hires', 'large']) {
        for (const image of images) {
            if (image.type !== type) continue;
            const url = safeUrl(image.data, isFilePath);
            if (url) return url;
        }
    }
    return source;
}

function MediaStage({ kind, item, poster, isFilePath, media, tis }) {
    if (media === 'never' && (kind === 'video' || kind === 'audio')) {
        return <MediaOff poster={poster} isFilePath={isFilePath} />;
    }

    const source = safeUrl(item?.data, isFilePath);
    if (!source) return <EllipsisText as="p">{itemLabel(item)}</EllipsisText>;
    const posterUrl = safeUrl(poster?.data, isFilePath);

    if (kind === 'image') {
        return <ImageStage tis={tis} item={item} source={source} original={originalImageUrl(tis, source, isFilePath)} />;
    }
    if (kind === 'video') return <video controls src={source} poster={posterUrl || undefined} />;
    if (kind === 'audio') return <audio controls src={source} />;
}

function Thumbnails({ items, isFilePath }) {
    if (items.length === 0) return null;
    return (
        <div className={styles['p-thumbs']}>
            {items.map((item, index) => {
                const source = safeUrl(item?.data, isFilePath);
                return (
                    <div className={styles['p-thumb']} key={`${itemLabel(item)}-${index}`}>
                        {source ? <img src={source} alt="" /> : null}
                        <EllipsisText>{itemLabel(item)}</EllipsisText>
                    </div>
                );
            })}
        </div>
    );
}

export function Stage({ tis, isFilePath, readText, media: mediaOverride }) {
    const mediaPreference = usePreference('media');
    const stage = pickStage(tis);
    if (stage.kind === null && stage.poster === null) return <StagePlaceholder />;
    const media = mediaOverride ?? mediaPreference;
    const mediaMode = media === 'always' || media === 'never' ? media : 'click';
    const isHtmlFile = stage.kind === 'html' && typeof stage.item?.html !== 'string';
    const title = isHtmlFile ? itemLabel(stage.item) || 'Published media' : 'Published media';

    return (
        <Card title={title} titleAs={StageHeading}>
            {stage.kind === 'html' ? (
                <HtmlStage
                    item={stage.item}
                    poster={stage.poster}
                    isFilePath={isFilePath}
                    readText={readText}
                    media={mediaMode}
                />
            ) : (
                <div className={stage.kind === 'image' ? undefined : styles['p-stage-frame']}>
                    <MediaStage
                        kind={stage.kind}
                        item={stage.item}
                        poster={stage.poster}
                        isFilePath={isFilePath}
                        media={mediaMode}
                        tis={tis}
                    />
                </div>
            )}
            {['images', 'audio', 'video'].map((key) => {
                const notice = tisListNotice(tis, key);
                const label = key === 'images' ? 'Images' : key === 'audio' ? 'Audio' : 'Video';
                return notice ? <div key={key} className={styles['p-stage-notice']}>{`${label} (${notice})`}</div> : null;
            })}
            <Thumbnails items={stage.thumbnails} isFilePath={isFilePath} />
        </Card>
    );
}
