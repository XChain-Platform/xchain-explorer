// Copyright © 2025-2026 Dankest, LLC
// SPDX-License-Identifier: AGPL-3.0-or-later

import { useEffect, useState } from 'react';
import { isCoin } from '../../api/networks.js';
import { actionPath } from '../../dispenser/dispenser.js';
import { EllipsisText } from '../../parts/EllipsisText.jsx';
import { actionRefTarget } from '../../tis/dataRefs.js';
import { jsonLink } from '../../tis/jsonLink.js';
import { fileLabel } from '../action/fileContent.js';
import styles from './token.module.css';

// Links to the file's content on its action page, under the file's own name once that is read.
function FileLink({ text, target, readFileName }) {
    const { coin, index } = target;
    const [name, setName] = useState(null);
    useEffect(() => {
        let active = true;
        setName(null);
        readFileName(coin, index).then((value) => { if (active) setName(value); });
        return () => { active = false; };
    }, [coin, index, readFileName]);
    return <EllipsisText as="a" href={`${actionPath(coin, index)}?tab=file`}>{name ?? text}</EllipsisText>;
}

// The Description row: a link when the description names a JSON file, else its text.
export function DescriptionValue({ text, coin, readFileName }) {
    const target = coin && readFileName ? actionRefTarget(text, coin) : null;
    if (target && isCoin(target.coin)) {
        return <FileLink text={text} target={target} readFileName={readFileName} />;
    }
    const link = jsonLink(text);
    return (
        <span className={styles.description}>
            {link ? (
                <>
                    <a href={link.href} target="_blank" rel="noopener noreferrer nofollow">{fileLabel(link.address)}</a>
                    {link.rest}
                </>
            ) : text}
        </span>
    );
}
