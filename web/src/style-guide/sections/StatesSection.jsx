// Copyright © 2025–2026 Dankest, LLC
//
// SPDX-License-Identifier: AGPL-3.0-or-later
//
// This file is part of XChain Platform. Licensed under the GNU Affero
// General Public License v3.0 or later; see LICENSE.md. A commercial
// license (without AGPL source-disclosure terms) is available -
// contact legal@dankest.llc.

import { EmptyState } from '@xchain-wallet/core/ui/EmptyState.jsx';
import { StatusMessage } from '@xchain-wallet/core/ui/StatusMessage.jsx';
import { NotFound, NotFoundActions } from '../../shell/NotFound.jsx';
import {
    ChainErrors, LoadingState, PageState, RateLimitCountdown,
} from '../../shell/PageState.jsx';
import explorerRules from '../explorerRules.json';
import {
    Guidance, LiveExample, Markup, Section,
} from '../kit.jsx';

export const order = 70;

export const sections = [
    { id: 'page-states', title: 'Page states' },
    { id: 'site-page-not-found', title: 'Site page not found' },
    { id: 'empty-state', title: 'Empty state' },
    { id: 'status-messages', title: 'Status messages' },
];

const statusVariants = [
    ['status', 'Explorer data is up to date.'],
    ['info', 'This record includes confirmed chain data.'],
    ['note', 'Amounts are shown in the selected unit.'],
    ['warning', 'Some chain data may be delayed.'],
    ['error', 'The explorer request failed.'],
    ['success', 'The explorer request completed.'],
    ['danger', 'The requested action could not be completed.'],
    ['critical', 'This record failed an integrity check.'],
];

const noop = () => {};
const notFoundExampleDocument = Object.freeze({
    location: Object.freeze({ pathname: '/testnet/no-such-page' }),
});

function measuredValue(id) {
    return explorerRules.rules.find((rule) => rule.id === id)?.value;
}

function Example({ id, children }) {
    return <div data-state-example={id}>{children}</div>;
}

function PageStates() {
    return (
        <Section
            id="page-states"
            title="Page states"
            tag="CANONICAL · PageState"
            kicker="One boundary owns loading, missing records, failed requests, and rate limits."
        >
            <Guidance
                what="PageState selects the canonical whole-page response for an explorer request."
                when="Wrap page content whose request may still be loading or may fail."
                whenNot="For an empty successful list or a message within otherwise usable content."
                sizing={(
                    <>
                        Page titles measure <code>{measuredValue('heading-font-size-page-title')}</code>.
                        {' '}Action button radii measure{' '}
                        <code>{measuredValue('button-radius-variants')}</code>.
                    </>
                )}
                variants="Loading, record not found, error, and rate-limit countdown."
                doRule="Pass a retry callback for recoverable failures and let PageState own the message."
                dontRule="Do not replace a loading state with stale content or expose raw request errors."
            />
            <Markup>
{`<PageState loading />
<PageState notFound />
<PageState error={new Error('The explorer request failed.')} onRetry={reload} />
<PageState rateLimitSeconds={30} onRetry={reload} />`}
            </Markup>
            <LiveExample label="PageState: loading" minHeight={160}>
                <Example id="page-state-loading"><PageState loading /></Example>
            </LiveExample>
            <LiveExample label="PageState: record not found" minHeight={220}>
                <Example id="page-state-not-found"><PageState notFound /></Example>
            </LiveExample>
            <LiveExample label="PageState: error" minHeight={180}>
                <Example id="page-state-error">
                    <PageState error={new Error('The explorer request failed.')} onRetry={noop} />
                </Example>
            </LiveExample>
            <LiveExample label="PageState: rate limit" minHeight={140}>
                <Example id="page-state-rate-limit">
                    <PageState rateLimitSeconds={30} onRetry={noop} />
                </Example>
            </LiveExample>
        </Section>
    );
}

function SitePageNotFound() {
    return (
        <Section
            id="site-page-not-found"
            title="Site page not found"
            tag="CANONICAL · NotFound"
            kicker="Unknown routes lead back to the explorer home page or its search."
        >
            <Guidance
                what="NotFound is the complete site-level response for a route that does not exist."
                when="The router cannot resolve a path to an explorer page."
                whenNot="For a valid detail route whose requested chain record is missing."
                sizing={(
                    <>
                        The page title measures{' '}
                        <code>{measuredValue('heading-font-size-page-title')}</code>, and action button
                        {' '}radii measure <code>{measuredValue('button-radius-variants')}</code>.
                    </>
                )}
                variants="The home action targets the active network when one is available; search stays on the page."
                doRule="Offer both Go to the home page and Search the explorer."
                dontRule="Do not strand an unknown route without a route back into the explorer."
            />
            <Markup>{'<NotFound network="testnet" />'}</Markup>
            <LiveExample label="NotFound: unknown site route" minHeight={180}>
                <Example id="site-page-not-found">
                    <NotFound
                        network="testnet"
                        doc={notFoundExampleDocument}
                    />
                </Example>
            </LiveExample>
        </Section>
    );
}

function EmptyStates() {
    return (
        <Section
            id="empty-state"
            title="Empty state"
            tag="CANONICAL · EmptyState"
            kicker="A successful request with no rows explains what is missing and how to continue."
        >
            <Guidance
                what="EmptyState is the shared loaded-without-results treatment for lists and sections."
                when="The request succeeded and the resulting collection is empty."
                whenNot="While loading, after a request failure, or for an unknown route."
                sizing={(
                    <>
                        Content titles measure{' '}
                        <code>{measuredValue('heading-font-size-content-title')}</code>, and action button
                        {' '}radii measure <code>{measuredValue('button-radius-variants')}</code>.
                    </>
                )}
                variants="Title and body only, one primary action, or primary and secondary actions."
                doRule="Name the absent content and provide an action that can populate or refresh it."
                dontRule="Do not use an empty state before the request has completed successfully."
            />
            <Markup>
{`<EmptyState
    title="No transactions found"
    body="Transactions matching this filter appear here."
    actionLabel="Clear filters"
    onAction={clearFilters}
    secondaryActionLabel="Refresh"
    onSecondaryAction={reload}
/>`}
            </Markup>
            <LiveExample label="EmptyState: actions" minHeight={180}>
                <Example id="empty-state">
                    <EmptyState
                        title="No transactions found"
                        body="Transactions matching this filter appear here."
                        actionLabel="Clear filters"
                        onAction={noop}
                        secondaryActionLabel="Refresh"
                        onSecondaryAction={noop}
                    />
                </Example>
            </LiveExample>
        </Section>
    );
}

function StatusMessages() {
    return (
        <Section
            id="status-messages"
            title="Status messages"
            tag="CANONICAL · StatusMessage"
            kicker="Inline notices use one shared treatment while tone and announcement semantics convey intent."
        >
            <Guidance
                what="StatusMessage presents an inline informational, cautionary, failure, or success notice."
                when="A message belongs to the current page and should remain visible with its content."
                whenNot="For a missing route, an empty successful list, or a field-level validation message."
                sizing="No StatusMessage-specific value is recorded in explorerRules.json; the message fills its content column."
                variants="Status, info, note, warning, error, success, danger, and critical."
                doRule="Choose the variant by meaning and include a short title when it helps the message scan."
                dontRule="Do not choose a severe variant only for visual emphasis or stack duplicate notices."
            />
            <Markup>
{`<StatusMessage variant="warning" title="Chain data delayed">
    The latest block may take a moment to appear.
</StatusMessage>
<StatusMessage
    variant="error"
    action={{ label: 'Try again', onAction: reload }}
>
    The explorer request failed.
</StatusMessage>`}
            </Markup>
            <LiveExample label="StatusMessage: every variant" minHeight={560}>
                <Example id="status-messages">
                    <div style={{ display: 'grid', gap: 'var(--xc-space-3)' }}>
                        {statusVariants.map(([variant, message]) => (
                            <StatusMessage
                                key={variant}
                                variant={variant}
                                title={variant}
                                testId={`status-message-${variant}`}
                            >
                                {message}
                            </StatusMessage>
                        ))}
                    </div>
                </Example>
            </LiveExample>
        </Section>
    );
}

export default function StatesSection() {
    return (
        <>
            <PageStates />
            <SitePageNotFound />
            <EmptyStates />
            <StatusMessages />
        </>
    );
}
