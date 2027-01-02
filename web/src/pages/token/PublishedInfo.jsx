/*********************************************************************
 *
 * Copyright © 2025–2026 Dankest, LLC
 * Based on XChain Platform by Dankest, LLC – https://dankest.llc
 *
 * SPDX-License-Identifier: AGPL-3.0-or-later
 *
 * This file is part of XChain Platform. Licensed under the GNU Affero
 * General Public License v3.0 or later; see LICENSE.md. A commercial
 * license (without AGPL source-disclosure terms) is available -
 * contact legal@dankest.llc.
 *
 *********************************************************************/

import { Card } from '../../parts/Card.jsx';
import { EllipsisText } from '../../parts/EllipsisText.jsx';
import { Tag } from '../../parts/Tag.jsx';
import { tisListNotice } from '../../tis/tisFields.js';
import { PublishedPlaceholder } from './EmptyOverview.jsx';
import { PublishedDescription } from './PublishedDescription.jsx';
import { publishedInfo } from './publishedInfo.js';
import styles from './publishedInfo.module.css';

export function PublishedInfo({
    tis, isFilePath, coin, plainDescription = null, metadataFailed = false,
}) {
    const info = publishedInfo(tis, isFilePath, coin);
    const categoryNotice = tisListNotice(tis, 'categories');
    const fileNotice = tisListNotice(tis, 'files');
    const description = tis == null ? plainDescription : info.description;
    const descriptionClass = [
        styles['p-description'],
        tis == null ? styles.plainDescription : '',
    ].filter(Boolean).join(' ');
    const isEmpty = info.description === null
        && info.website === null
        && info.categories.length === 0
        && info.files.length === 0;

    return (
        <Card title="Published information">
            <EllipsisText as="h3" className={styles['p-published-name']}>{info.name}</EllipsisText>
            {description !== null
                ? <PublishedDescription key={description} text={description} className={descriptionClass} />
                : null}
            {isEmpty ? (
                <PublishedPlaceholder
                    hasDescription={description !== null}
                    metadataFailed={tis == null && metadataFailed}
                />
            ) : null}
            {info.website !== null ? (
                <div className={styles['p-info-block']}>
                    <div>Website</div>
                    <div className={styles['p-info-link']}>
                        {info.website.href !== null
                            ? <EllipsisText as="a" href={info.website.href} rel="noopener noreferrer nofollow">{info.website.text}</EllipsisText>
                            : <EllipsisText>{info.website.text}</EllipsisText>}
                    </div>
                </div>
            ) : null}
            {info.categories.length > 0 ? (
                <div className={styles['p-info-block']}>
                    <div>{categoryNotice ? `Categories (${categoryNotice})` : 'Categories'}</div>
                    <div className={styles['p-categories']}>
                        {info.categories.map((category, index) => (
                            <Tag key={`${category.type}:${category.data}:${index}`}>
                                <EllipsisText>{`${category.type}: ${category.data}`}</EllipsisText>
                            </Tag>
                        ))}
                    </div>
                </div>
            ) : null}
            {info.files.length > 0 ? (
                <div className={styles['p-info-block']}>
                    <div>{fileNotice ? `Files (${fileNotice})` : 'Files'}</div>
                    <ul className={styles['p-files']}>
                        {info.files.map((file, index) => (
                            <li key={`${file.name}:${file.type}:${index}`}>
                                {file.href && file.title
                                    ? <strong><EllipsisText as="a" href={file.href}>{file.title}</EllipsisText></strong>
                                    : <EllipsisText as="strong">{file.title}</EllipsisText>}
                                {file.name !== file.title ? <EllipsisText>{file.name}</EllipsisText> : null}
                                <EllipsisText>{file.type}</EllipsisText>
                            </li>
                        ))}
                    </ul>
                </div>
            ) : null}
        </Card>
    );
}
