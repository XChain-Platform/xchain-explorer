// Copyright © 2025-2026 Dankest, LLC
// SPDX-License-Identifier: AGPL-3.0-or-later

import { cleanup, render, screen } from '@testing-library/react';
import { afterEach, describe, expect, it, vi } from 'vitest';

import { ListPage } from '../../../src/templates/ListPage.jsx';
import { configs } from '../../../src/templates/lists/governance.js';
import { schemaFixture } from '../../helpers/schemaFixture.js';

afterEach(cleanup);

const expected = [
    ['polls', 'polls', 'Polls', ['Block', 'Time', 'Creator', 'Token', 'Question', 'Status', 'Closes', 'Binding', 'Winner']],
    ['votes', 'votes', 'Ballots', ['Block', 'Time', 'Voter', 'Poll', 'Choice', 'Share']],
    ['vote_delegations', 'voteDelegations', 'Vote Delegations', ['Block', 'Time', 'Tick', 'Delegator', 'Delegate']],
    ['governance_proposals', 'governanceProposals', 'Governance Proposals', ['Proposal', 'Parameter', 'Current', 'Proposed', 'Status', 'Voting Ends', 'Activation', 'Proposer']],
    ['governance_votes', 'governanceVotes', 'Governance Votes', ['Time', 'Proposal', 'Voter', 'Vote']],
];

describe('governance list configs', () => {
    it('covers every Governance data-menu path with the legacy columns', () => {
        expect(configs.map((config) => [
            config.path,
            config.endpoint,
            config.title,
            config.columns.map(({ label }) => label),
        ])).toEqual(expected);
    });

    it('preserves resolved option labels and filtered governance links', () => {
        const polls = configs.find(({ path }) => path === 'polls');
        const ballots = configs.find(({ path }) => path === 'votes');
        const proposals = configs.find(({ path }) => path === 'governance_proposals');

        expect(polls.columns.find(({ label }) => label === 'Winner').field({
            winning_option: 0,
            options: '["Accept","Reject"]',
        })).toBe('0: Accept');
        expect(ballots.columns.find(({ label }) => label === 'Choice').field({
            choice: 1,
            poll_options: ['Accept', 'Reject'],
        })).toBe('1: Reject');
        expect(proposals.columns[0].link('proposal-7', {}, { coin: 'TBTC' }))
            .toBe('/TBTC/governance_votes/proposal-7/proposal');
    });

    it.each(configs)('renders $path against its API schema fixture', async (config) => {
        const response = schemaFixture(config.endpoint);
        const client = { read: vi.fn().mockResolvedValue(response) };

        render(
            <ListPage
                coin="TBTC"
                network="testnet"
                path={config.path}
                client={client}
                pageConfig={config}
            />,
        );

        expect(screen.getByRole('heading', { name: config.title })).toBeTruthy();
        const table = await screen.findByRole('table');
        expect(Array.from(table.querySelectorAll('th'), (cell) => cell.textContent))
            .toEqual(config.columns.map(({ label }) => label));
        expect(client.read).toHaveBeenCalledWith(
            config.endpoint,
            { COIN: 'TBTC' },
            { query: { limit: 10 } },
        );
    });
});
