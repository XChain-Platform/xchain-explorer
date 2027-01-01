// Copyright © 2025-2026 Dankest, LLC
// SPDX-License-Identifier: AGPL-3.0-or-later

import { Component, createRef } from 'react';

/**
 * Holds a QR code at its place on the screen while the page around it changes, so that a
 * message which appears above it never moves a code somebody is scanning.
 *
 * A change of `input`, what the visitor typed and chose, may move the code: there the page
 * stays where the visitor is typing.
 */
export class SteadyCode extends Component {
    box = createRef();

    place() {
        return this.box.current?.querySelector('svg[role="img"]')?.getBoundingClientRect() ?? null;
    }

    getSnapshotBeforeUpdate() {
        const place = this.place();
        return place && place.bottom > 0 && place.top < window.innerHeight ? place.top : null;
    }

    componentDidUpdate(props, state, before) {
        const after = this.place()?.top;
        if (before === null || after === undefined || after === before) return;
        if (props.input !== this.props.input) return;
        window.scrollBy({ top: after - before, behavior: 'instant' });
    }

    render() {
        return <div className={this.props.className} ref={this.box}>{this.props.children}</div>;
    }
}
