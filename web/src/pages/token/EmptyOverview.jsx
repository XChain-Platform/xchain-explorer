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

import {
    FileText,
    Globe,
    ImagePlus,
    Paperclip,
    Tags,
} from 'lucide-react';

import { Card } from '../../parts/Card.jsx';
import styles from './emptyOverview.module.css';

export const TIS_GUIDE_URL = 'https://docs.xchain.io/protocol/token-information-standard';
export const TIS_EXAMPLE_URL = 'https://docs.xchain.io/protocol/json/token-information-standard-v1.1.2-example.json';

const hints = [
    {
        Icon: FileText,
        label: 'Add a description',
        text: 'Tell holders what this token is for.',
    },
    {
        Icon: Globe,
        label: 'Add a website link',
        text: 'Send people to your project.',
    },
    {
        Icon: Tags,
        label: 'Add categories',
        text: 'Help people find your token.',
    },
    {
        Icon: Paperclip,
        label: 'Add files',
        text: 'Share documents, downloads or art.',
    },
];

export function StagePlaceholder() {
    return (
        <Card title="Token art">
            <div className={styles['stage-placeholder']}>
                <ImagePlus aria-hidden="true" size={18} />
                <h3>Show off this token</h3>
                <p>
                    Art, video, audio or an interactive page published for this token appears here.
                    {' '}Add images, video or audio to the token&apos;s TIS file, or add an HTML file
                    {' '}for interactive content.
                </p>
                <a href={TIS_GUIDE_URL}>How to publish token content</a>
            </div>
        </Card>
    );
}

export function PublishedPlaceholder({ hasDescription = false, metadataFailed = false }) {
    return (
        <div className={styles['published-placeholder']}>
            {metadataFailed ? <p>
                The linked file could not be read. Link a Token Information Standard (TIS) file
                {' '}to add a website, categories and files.
            </p> : hasDescription ? <p>
                No file is linked yet. Link a Token Information Standard (TIS) file to add a website,
                {' '}categories and files.
            </p> : <p>
                Nothing published yet. Is this your token? Publish a Token Information Standard
                {' '}(TIS) file and link it from the token&apos;s description, and this card fills in.
            </p>}
            <div className={styles.hints}>
                {hints.filter(({ Icon }) => !hasDescription || Icon !== FileText).map(({ Icon, label, text }) => (
                    <div className={styles.hint} key={label}>
                        <Icon aria-hidden="true" size={18} />
                        <div>
                            <strong>{label}</strong>
                            <span>{text}</span>
                        </div>
                    </div>
                ))}
            </div>
            <div className={styles.links}>
                <a href={TIS_GUIDE_URL}>Read the TIS guide</a>
                <a href={TIS_EXAMPLE_URL}>See an example file</a>
            </div>
        </div>
    );
}
