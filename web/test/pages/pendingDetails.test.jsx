// Copyright © 2025-2026 Dankest, LLC
// SPDX-License-Identifier: AGPL-3.0-or-later

import { ActionDetails } from '../../src/actions/ActionDetails.jsx';
import { actionDetails } from '../../src/actions/details/index.js';
import { readFileSync } from 'node:fs';
import { cleanup, render, screen, fireEvent } from '@testing-library/react';
import { afterEach, describe, expect, it } from 'vitest';

import {
    pendingDetailsCell,
    PendingDetails,
    PendingPayload,
} from '../../src/pages/mempool/pendingDetails.jsx';

afterEach(cleanup);

function text(row) {
    return render(<PendingDetails coin="TBTC" row={row} />).container.textContent;
}

describe('pending action details', () => {
    it('shows one SEND recipient as an address', () => {
        expect(text({
            action: 'SEND',
            data: 'SEND|0|TOK|2.5|recipient-a|memo',
        })).toBe('recipient-a · 2.5 TOK');
    });

    it('totals a complete same-token SEND batch', () => {
        expect(text({
            action: 'SEND',
            data: 'SEND|1|TOK|2|recipient-a|3.5|recipient-b|memo',
        })).toBe('2 recipients · 5.5 TOK');
    });

    it.each([
        [{
            action: 'SEND',
            data: 'SEND|1|TOK|2|recipient-a|3|recipient-b|memo',
            pending: { credits: [
                { address: 'recipient-a', tick: 'TOK', amount: '2' },
                { address: 'recipient-b', tick: 'OTHER', amount: '3' },
            ] },
        }],
        [{ action: 'SEND', data: 'SEND|1|TOK|missing-address' }],
        [{ action: 'MYSTERY', data: 'MYSTERY|opaque' }],
    ])('keeps the raw payload when a total would require guessing', (row) => {
        expect(text(row)).toBe(row.data);
    });

    it('uses bounded server summary fields without needing the raw SEND payload', () => {
        expect(text({
            action: 'SEND',
            recipient_count: 570,
            recipient_total: '658155.24',
            recipient_tick: 'XCHAIN',
            data: 'SEND|1|XCHAIN|truncated',
        })).toBe('570 recipients · 658,155.24 XCHAIN');
    });

    it.each([1440, 390])('keeps the longest pending summary on one line at %ipx', (width) => {
        const token = 'T'.repeat(250);
        const stylesheet = readFileSync(
            'web/src/pages/mempool/pendingDetails.module.css',
            'utf8',
        );

        expect(pendingDetailsCell().wrap).toBeFalsy();
        expect(pendingDetailsCell().width).toBe('14rem');
        const view = render(
            <div style={{ width: `${width}px` }}>
                <PendingDetails
                    coin="TBTC"
                    row={{
                        action: 'SEND',
                        recipient_count: 8_050,
                        recipient_total: '21000000.123456789012345678',
                        recipient_tick: token,
                    }}
                    fitted
                />
            </div>,
        );
        const details = view.container.firstElementChild.firstElementChild;
        expect(details.className).toContain('listLine');
        expect(details.textContent).toBe(`21,000,000.12345678 ${token} to 8050 recipients`);
        for (const rule of [/\.listLine\s*{([^}]*)}/, /\.listLine\s+:global\(\[data-fit-sentence\]\)\s*{([^}]*)}/]) {
            const body = stylesheet.match(rule)[1];
            expect(body).toMatch(/white-space:\s*nowrap;/);
            expect(body).toMatch(/overflow:\s*hidden;/);
            expect(body).toMatch(/text-overflow:\s*ellipsis;/);
            expect(body).not.toMatch(/overflow-wrap|white-space:\s*normal/);
        }
    });

    it.each([
        ['one token', { recipient_count: 135, recipient_total: '2.5', recipient_tick: 'TOK' }],
        ['several tokens', { pending_counts: { credits: 135 }, pending_totals: { credits: [
            { tick: 'AAA', amount: '1' }, { tick: 'BBB', amount: '2' },
        ] } }],
        ['no amount yet', { recipient_count: 135, recipient_tick: 'TOK' }],
        ['one recipient', { recipient_count: 1, recipient_total: '2.5', recipient_tick: 'TOK', recipient_address: 'recipient-a' }],
    ])('words a waiting send of %s as an indexed one is worded', (name, fields) => {
        const row = { action: 'SEND', ...fields };
        const indexed = {
            'one token': { leg_count: 135, leg_total: '2.5', mixed_tokens: false, tick: 'TOK' },
            'several tokens': { leg_count: 135, mixed_tokens: true },
            'no amount yet': { leg_count: 135, mixed_tokens: false, tick: 'TOK' },
            'one recipient': { amount: '2.5', tick: 'TOK', destination: 'recipient-a' },
        }[name];
        const waiting = render(<PendingDetails coin="TBTC" row={row} fitted />).container.innerHTML;
        cleanup();
        const home = render(
            <ActionDetails coin="TBTC" segments={actionDetails('SEND', indexed, 'TBTC')} />,
        ).container.innerHTML;
        expect(waiting).toContain(home);
    });

    it('shows a long payload as one plain line and wraps it only after a click', () => {
        const value = `MESSAGE|${'x'.repeat(10_000)}`;
        render(<PendingPayload value={value} />);

        expect(screen.queryByTestId('pending-payload')).toBeNull();
        const toggle = screen.getByRole('button');
        expect(toggle.querySelector('svg')).toBeNull();
        fireEvent.click(toggle);
        expect(screen.getByTestId('pending-payload').textContent).toBe(value);
        fireEvent.click(toggle);
        expect(screen.queryByTestId('pending-payload')).toBeNull();

        const css = readFileSync('web/src/pages/mempool/pendingDetails.module.css', 'utf8');
        expect(css).toMatch(/\.payloadToggle\[aria-expanded='true'\]\s*{\s*max-height:\s*40vh;\s*overflow-y:\s*auto;/);
        const button = css.match(/\.payloadToggle\s*{([^}]*)}/)[1];
        expect(button).toMatch(/border:\s*0;/);
        expect(button).toMatch(/background:\s*none;/);
        expect(button).toMatch(/font:\s*inherit;/);
        expect(button).toMatch(/color:\s*inherit;/);
        expect(css.match(/\.payloadLine\s*{([^}]*)}/)[1]).toMatch(/text-overflow:\s*ellipsis;\s*white-space:\s*nowrap;/);
    });
});
