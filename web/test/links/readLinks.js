// Copyright (c) 2025-2026 Dankest, LLC
// SPDX-License-Identifier: AGPL-3.0-or-later

// Runs inside the page: reads how every visible link below the header is drawn,
// the footer and the examples in the frames of the style guide included.
// Two named exceptions keep their own look: the footer and the bubbles.
export function readLinks() {
    const root = document.querySelector('#root > div > div');
    if (!root) return { links: [], lookalikes: [], clickable: [] };
    // The examples of the style guide can stand in another theme than the page.
    const blues = new Map();
    const blueOf = (element) => {
        const { body } = element.ownerDocument;
        if (!blues.has(body)) {
            const probe = element.ownerDocument.createElement('i');
            probe.style.color = 'var(--xc-link)';
            body.append(probe);
            blues.set(body, getComputedStyle(probe).color);
            probe.remove();
        }
        return blues.get(body);
    };

    const canvas = document.createElement('canvas').getContext('2d', { willReadFrequently: true });
    const rgba = (color) => {
        canvas.clearRect(0, 0, 1, 1);
        canvas.fillStyle = color;
        canvas.fillRect(0, 0, 1, 1);
        return [...canvas.getImageData(0, 0, 1, 1).data];
    };
    const backgroundOf = (element) => {
        const layers = [];
        for (let node = element; node; node = node.parentElement) {
            const layer = rgba(getComputedStyle(node).backgroundColor);
            if (layer[3] > 0) layers.push(layer);
            if (layer[3] === 255) break;
        }
        return layers.reverse().reduce((under, layer) => (
            under.map((value, index) => value + (layer[index] - value) * (layer[3] / 255))
        ), [255, 255, 255]);
    };
    const light = (color) => color.slice(0, 3).map((value) => value / 255)
        .map((value) => (value <= 0.03928 ? value / 12.92 : ((value + 0.055) / 1.055) ** 2.4))
        .reduce((sum, value, index) => sum + value * [0.2126, 0.7152, 0.0722][index], 0);
    const contrast = (element) => {
        const [low, high] = [light(rgba(getComputedStyle(element).color)), light(backgroundOf(element))]
            .sort((a, b) => a - b);
        return (high + 0.05) / (low + 0.05);
    };
    // A button, a tile or a bubble draws its own box.
    const drawsBox = (element) => {
        const style = getComputedStyle(element);
        return parseFloat(style.borderTopWidth) > 0 || rgba(style.backgroundColor)[3] > 0;
    };
    const boxed = (element) => getComputedStyle(element).textDecorationLine === 'none' && drawsBox(element);
    const bubbleOf = (text) => text.closest('[data-bubble]');
    const kindOf = (anchor, texts) => {
        if (anchor.closest('footer')) return 'footer';
        if (anchor.matches('.swagger-ui a.nostyle')) return 'reference heading';
        if (texts.length > 0 && texts.every(bubbleOf)) return 'bubble';
        if (!boxed(anchor)) return 'text';
        return anchor.querySelector('[data-link-text]') ? 'tile' : 'button';
    };

    const shown = (element) => {
        if (!element.checkVisibility({ visibilityProperty: true, opacityProperty: true })) return false;
        const box = element.getBoundingClientRect();
        return box.width > 1 && box.height > 1;
    };
    const lineOf = (element) => {
        const style = getComputedStyle(element);
        return style.textDecorationLine.includes('underline') ? {
            thickness: style.textDecorationThickness,
            offset: style.textUnderlineOffset,
            color: style.textDecorationColor,
            style: style.textDecorationStyle,
        } : null;
    };
    // A line reaches the text through boxes in the flow, not into inline blocks or floats.
    const paintedLine = (element, top) => {
        for (let node = element; node; node = node.parentElement) {
            const line = lineOf(node);
            if (line) return line;
            if (node === top) return null;
            const { display, position, float } = getComputedStyle(node);
            if (display.startsWith('inline-') || float !== 'none' || /absolute|fixed/.test(position)) return null;
        }
        return null;
    };
    const textParents = (element) => {
        const parents = new Set();
        const walker = document.createTreeWalker(element, NodeFilter.SHOW_TEXT);
        while (walker.nextNode()) {
            const parent = walker.currentNode.parentElement;
            if (walker.currentNode.data.trim() && !parent.closest('svg, style') && shown(parent)) parents.add(parent);
        }
        return [...parents];
    };

    const roots = [root, ...document.querySelectorAll('#root > div > footer')];
    for (const frame of root.querySelectorAll('iframe')) {
        if (frame.contentDocument?.body) roots.push(frame.contentDocument.body);
    }
    const menus = 'header:has(nav), [role="listbox"], [role="menu"]';
    const all = (selector) => roots.flatMap((top) => [...top.querySelectorAll(selector)])
        .filter((element) => !element.closest(menus));

    const links = all('a[href]').map((anchor, index) => {
        const texts = shown(anchor) ? textParents(anchor) : [];
        const kind = kindOf(anchor, texts);
        const blue = blueOf(anchor);
        const faults = new Set();
        const exempt = texts.filter((text) => kind === 'footer' || bubbleOf(text));
        for (const text of exempt) {
            if (getComputedStyle(text).color === blue) faults.add('looks like a text link: blue');
            if (paintedLine(text, anchor)) faults.add('looks like a text link: underline');
            if (kind !== 'footer' && !drawsBox(bubbleOf(text))) faults.add('a bubble without a box');
        }
        const judged = texts.filter((text) => !exempt.includes(text) && (
            kind === 'text' || (kind === 'tile' && text.closest('[data-link-text]'))
        ));
        for (const text of judged) {
            const { color } = getComputedStyle(text);
            const line = paintedLine(text, anchor);
            if (color !== blue) faults.add(`color ${color}`);
            if (!line) faults.add('no underline');
            else {
                if (line.color !== blue) faults.add(`line color ${line.color}`);
                if (line.thickness !== '1px') faults.add(`line thickness ${line.thickness}`);
                if (line.offset !== '2px') faults.add(`line distance ${line.offset}`);
                if (line.style !== 'solid') faults.add(`line style ${line.style}`);
            }
        }
        return {
            index,
            kind,
            text: anchor.textContent.trim().replace(/\s+/g, ' ').slice(0, 60),
            href: anchor.getAttribute('href'),
            className: anchor.className,
            hasText: texts.length > 0,
            contrast: judged.length ? Math.min(...judged.map(contrast)) : null,
            background: judged.length ? backgroundOf(judged[0]).map(Math.round).join(',') : null,
            faults: [...faults],
        };
    });

    const lookalikes = [];
    const clickable = [];
    for (const element of all('*')) {
        if (element.closest('a[href], svg') || !shown(element)) continue;
        const style = getComputedStyle(element);
        const blue = blueOf(element);
        const ownText = [...element.childNodes].some((node) => node.nodeType === 3 && node.data.trim());
        const button = element.closest('button, [role="tab"], [role="button"], input, select, label, summary');
        if (ownText && !element.closest('[role="tab"]') && (button ? lineOf(element) : style.color === blue || lineOf(element))) {
            lookalikes.push({ text: element.textContent.trim().slice(0, 60), className: element.className, blue: style.color === blue });
        }
        if (style.cursor === 'pointer' && !button && getComputedStyle(element.parentElement).cursor !== 'pointer') {
            clickable.push({ tag: element.tagName, text: element.textContent.trim().slice(0, 60), className: String(element.className) });
        }
    }
    return { links, lookalikes, clickable };
}
