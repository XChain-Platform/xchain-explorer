// Copyright © 2025-2026 Dankest, LLC
// SPDX-License-Identifier: AGPL-3.0-or-later

import { cleanup, render, screen } from '@testing-library/react';
import { afterEach, describe, expect, it } from 'vitest';

import partStyles from '../../../src/parts/parts.module.css';
import {
    contractCodeHashValue,
    contractDeployerValue,
    contractStatusValue,
} from '../../../src/templates/details/contractHeaderValues.jsx';

afterEach(cleanup);

describe('contract header values', () => {
    it('renders valid status with the success tone', () => {
        render(contractStatusValue('valid'));

        const tag = screen.getByText('Valid');
        expect(tag.classList).toContain(partStyles.success);
    });

    it('capitalizes invalid status without the success tone', () => {
        render(contractStatusValue('invalid: x'));

        const tag = screen.getByText('Invalid: x');
        expect(tag.classList).not.toContain(partStyles.success);
    });

    it('links the deployer address on the selected coin', () => {
        const address = 'tb1ql64k3uy9zgamkck5v6zwf7zantafzggse38nnl';
        render(contractDeployerValue(address, 'TBTC'));

        const link = screen.getByRole('link');
        expect(link.getAttribute('href')).toBe(`/TBTC/address/${address}`);
        expect(link.getAttribute('title')).toBe(address);
        expect(link.style.whiteSpace).toBe('nowrap');
    });

    it('shortens a 64-character code hash while preserving its title', () => {
        const hash = '0123456789abcdef'.repeat(4);
        render(contractCodeHashValue(hash));

        const value = screen.getByTitle(hash);
        expect(value.textContent).toBe('0123456789ab…89abcdef');
        expect(value.style.fontFamily).toBe('var(--xc-font-mono)');
        expect(value.style.whiteSpace).toBe('nowrap');
    });

    it('shows a 20-character code hash whole', () => {
        const hash = '0123456789abcdefghij';
        render(contractCodeHashValue(hash));

        expect(screen.getByTitle(hash).textContent).toBe(hash);
    });

    it.each([
        ['status', contractStatusValue, null],
        ['deployer', contractDeployerValue, undefined],
        ['code hash', contractCodeHashValue, ''],
    ])('renders a dash for a missing %s', (label, renderValue, value) => {
        const view = render(renderValue(value, 'TBTC'));

        expect(view.container.textContent).toBe('–');
    });
});
