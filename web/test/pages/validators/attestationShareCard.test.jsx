// Copyright © 2025–2026 Dankest, LLC
// Based on XChain Platform by Dankest, LLC – https://dankest.llc
//
// SPDX-License-Identifier: AGPL-3.0-or-later
//
// This file is part of XChain Platform. Licensed under the GNU Affero
// General Public License v3.0 or later; see LICENSE.md. A commercial
// license (without AGPL source-disclosure terms) is available -
// contact legal@dankest.llc.

import { cleanup, render, within } from '@testing-library/react';
import { afterEach, describe, expect, it } from 'vitest';

import { AttestationShareCard } from '../../../src/pages/validators/AttestationShareCard.jsx';

const attestations = {
    validators: 7,
    fulfilled: 33,
    missed: 45,
    slashed: 0,
    last_updated_block: 152108,
    quality_min: '0.0000',
    quality_max: '0.0000',
};

afterEach(cleanup);

describe('AttestationShareCard', () => {
    it('renders the sample share, window, non-zero legend entries, and report', () => {
        const view = render(<AttestationShareCard summary={{ attestations }} />);
        const chart = view.getByRole('img', {
            name: 'Attestation rounds fulfilled against missed',
        });
        const legend = view.getByRole('list', {
            name: 'Attestation rounds fulfilled against missed legend',
        });

        expect(view.getByRole('heading', { level: 3, name: 'Attestation share' })).toBeTruthy();
        expect(view.getByText('all time, last updated block 152,108')).toBeTruthy();
        expect(chart.textContent).toContain('42%');
        expect(within(legend).getByText('fulfilled')).toBeTruthy();
        expect(within(legend).getByText('33')).toBeTruthy();
        expect(within(legend).getByText('missed')).toBeTruthy();
        expect(within(legend).getByText('45')).toBeTruthy();
        expect(within(legend).queryByText('slashed')).toBeNull();
        expect(view.getByText(
            '7 validators reported, none slashed. Quality score 0.0000 on every row.',
        )).toBeTruthy();
    });

    it('reports a quality range and includes a non-zero slashed segment', () => {
        const summary = {
            attestations: {
                ...attestations,
                slashed: 2,
                quality_min: '0.1250',
                quality_max: '0.8750',
            },
        };
        const view = render(<AttestationShareCard summary={summary} />);
        const legend = view.getByRole('list', {
            name: 'Attestation rounds fulfilled against missed legend',
        });

        expect(within(legend).getByText('slashed')).toBeTruthy();
        expect(within(legend).getByText('2')).toBeTruthy();
        expect(view.getByText(
            '7 validators reported. Quality score from 0.1250 to 0.8750.',
        )).toBeTruthy();
    });

    it('shows the zero-round state without a donut', () => {
        const summary = {
            attestations: {
                ...attestations,
                fulfilled: 0,
                missed: 0,
                last_updated_block: null,
            },
        };
        const view = render(<AttestationShareCard summary={summary} />);

        expect(view.getByText('all time')).toBeTruthy();
        expect(view.getByText('No attestation rounds recorded yet.')).toBeTruthy();
        expect(view.queryByRole('img', {
            name: 'Attestation rounds fulfilled against missed',
        })).toBeNull();
    });

    it('shows the unavailable state for null counters', () => {
        const view = render(<AttestationShareCard summary={{ attestations: null }} />);

        expect(view.getByText('all time')).toBeTruthy();
        expect(view.getByText(
            'Attestation counters are not available on this chain.',
        )).toBeTruthy();
        expect(view.queryByRole('img', {
            name: 'Attestation rounds fulfilled against missed',
        })).toBeNull();
    });
});
