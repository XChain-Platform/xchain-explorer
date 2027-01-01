// Copyright © 2025-2026 Dankest, LLC
// SPDX-License-Identifier: AGPL-3.0-or-later

import { useLayoutEffect, useRef, useState } from 'react';
import styles from './dataTable.module.css';

export function EllipsisText({ children, as: Element = 'span', className = '', ...props }) {
    const ref = useRef(null);
    const [clipped, setClipped] = useState(false);

    useLayoutEffect(() => {
        const element = ref.current;
        if (!element) return;
        const view = element.ownerDocument.defaultView;
        const fonts = element.ownerDocument.fonts;
        let active = true;
        const measure = () => {
            if (!active) return;
            const whiteSpace = element.style.whiteSpace;
            element.style.whiteSpace = 'nowrap';
            setClipped(element.clientWidth > 0 && element.scrollWidth > element.clientWidth);
            element.style.whiteSpace = whiteSpace;
        };
        const observer = view.ResizeObserver ? new view.ResizeObserver(measure) : null;
        observer?.observe(element);
        view.addEventListener('resize', measure);
        fonts?.addEventListener('loadingdone', measure);
        fonts?.ready.then(measure);
        measure();
        return () => {
            active = false;
            observer?.disconnect();
            view.removeEventListener('resize', measure);
            fonts?.removeEventListener('loadingdone', measure);
        };
    }, [children, Element]);

    if (children == null || children === '') return null;
    return (
        <Element
            {...props}
            ref={ref}
            dir="auto"
            className={`${styles.ellipsis} ${className}`.trim()}
            title={children == null ? undefined : String(children)}
            tabIndex={clipped ? 0 : undefined}
        >
            {children}
        </Element>
    );
}
