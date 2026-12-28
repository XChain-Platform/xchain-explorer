// Copyright © 2025-2026 Dankest, LLC
// SPDX-License-Identifier: AGPL-3.0-or-later

import { Archive } from 'lucide-react';

import { Card } from '../../parts/Card.jsx';
import { DataTable } from '../../parts/DataTable.jsx';
import { int } from '../../parts/format.js';
import { SheetRows } from '../../parts/SheetRows.jsx';
import { Tag } from '../../parts/Tag.jsx';
import { DetailHeader } from '../DetailHeader.jsx';
import styles from './anchorArchiveCard.module.css';

// Mirror server gates from local_rows.js and shared_rows_5.js.
const ACTIVATION = Object.freeze({ mainnet: 6360000, testnet: 67858600, regtest: 0 });
const FOLD_ACTIVATION = Object.freeze({ mainnet: 0, testnet: 67962387 });
const UNKNOWN_VERSION = 'invalid: VERSION (unknown)';
const DASH = '-';

function present(value) {
    return value !== null && value !== undefined;
}

function pageNetwork(coin, fallback) {
    const symbol = String(coin ?? '').toUpperCase();
    if (symbol.startsWith('T')) return 'testnet';
    if (symbol.startsWith('R')) return 'regtest';
    return symbol ? 'mainnet' : fallback ?? null;
}

function activated(network, blockIndex) {
    if (!Object.hasOwn(ACTIVATION, network) || !present(blockIndex)) return null;
    const height = Number(blockIndex);
    return Number.isFinite(height) && height >= ACTIVATION[network];
}

function foldActive(network, blockIndex) {
    const threshold = FOLD_ACTIVATION[network];
    const height = Number(blockIndex);
    return Number.isFinite(threshold) && present(blockIndex)
        && Number.isFinite(height) && height >= threshold;
}

export function anchorArchiveRow(anchor) {
    const row = anchor ?? {};
    const sections = Array.isArray(row.sections) ? row.sections : [];
    return [...sections, row].find((section) => (
        !present(section?.chain) && present(section?.match_batch_seq)
    )) ?? null;
}

export function anchorHasArchive(anchor, coin) {
    const row = anchor ?? {};
    const network = pageNetwork(coin, row.network);
    const version = present(row.version) ? Number(row.version) : null;
    const active = activated(network, row.block_index_doge);
    const legacy = active === false;
    const undecoded = String(row.status) === UNKNOWN_VERSION;
    const preFold = !legacy && version === 3 && !foldActive(network, row.block_index_doge);
    const known = !legacy && !preFold && !undecoded && [0, 1, 2, 3].includes(version);
    let archive = known ? version !== 0 : !undecoded && present(row.match_batch_seq);
    if (known && version === 3) archive = anchorArchiveRow(row) !== null;
    return archive;
}

function plain(value) {
    return present(value) ? String(value) : DASH;
}

function number(value) {
    return present(value) ? int(value) : DASH;
}

function fullHash(value) {
    return <code className={styles.hash}>{plain(value)}</code>;
}

function archiveRowsHref(archive, coin) {
    const parts = [coin, 'anchor_rows', archive.network, archive.row_root];
    return `/${parts.map((part) => encodeURIComponent(String(part))).join('/')}`;
}

function form2Rows(archive, coin) {
    if (!present(archive.row_root) || !present(archive.row_count)) return [];
    return [
        { label: 'Row Root', value: fullHash(archive.row_root) },
        { label: 'Row Count', value: number(archive.row_count) },
        {
            label: 'Rows',
            value: <a href={archiveRowsHref(archive, coin)}>View proven archive rows</a>,
        },
    ];
}

function chunkLabel(row) {
    if (!present(row?.chunk_index) && !present(row?.total_chunks)) return DASH;
    const index = present(row.chunk_index) ? Number(row.chunk_index) + 1 : 1;
    return present(row.total_chunks) ? `${index} of ${Number(row.total_chunks)}` : String(index);
}

function legacyRows(archive) {
    return [
        { label: 'Batch CRC32', value: present(archive.batch_crc32)
            ? <code>{String(archive.batch_crc32)}</code> : DASH },
        { label: 'Chunk', value: chunkLabel(archive) },
        {
            label: 'Archive Size',
            value: present(archive.archive_b64_length) ? <>
                {int(archive.archive_b64_length)} base64 characters
                <div className={styles.note}>
                    The compressed archive body itself is not served here; check a copy against the batch CRC32 above.
                </div>
            </> : DASH,
        },
    ];
}

function archiveRows(archive, coin) {
    const rows = [
        { label: 'Batch Seq', value: plain(archive.match_batch_seq) },
        { label: 'Match Count', value: number(archive.match_count) },
    ];
    const rooted = form2Rows(archive, coin);
    return rooted.length > 0 ? [...rows, ...rooted] : [...rows, ...legacyRows(archive)];
}

function dogeCoin(coin) {
    const network = pageNetwork(coin);
    return network === 'testnet' ? 'TDOGE' : network === 'regtest' ? 'RDOGE' : 'DOGE';
}

function versionText(row) {
    const unparsed = present(row?.version) && Number(row.version) === 0
        && String(row.status) === UNKNOWN_VERSION;
    return !present(row?.version) || unparsed ? '?' : String(row.version);
}

function statusTone(status) {
    const value = present(status) ? String(status) : 'unknown';
    if (value === 'valid') return 'success';
    if (value === 'unverified') return 'warning';
    return value.startsWith('invalid') ? 'danger' : null;
}

function statusBadge(status) {
    const value = present(status) ? String(status) : 'unknown';
    return <Tag tone={statusTone(status)}>{value}</Tag>;
}

const CHUNK_COLUMNS = Object.freeze([
    Object.freeze({ label: 'Chunk', key: 'chunk', render: chunkLabel }),
    Object.freeze({
        label: 'Action',
        key: 'action_index',
        render: (row, index, { coin }) => present(row.action_index)
            ? <a href={`/${encodeURIComponent(coin)}/anchor/${encodeURIComponent(row.action_index)}`}>
                {int(row.action_index)}
            </a> : DASH,
    }),
    Object.freeze({ label: 'Version', key: 'version', render: (row) => `v${versionText(row)}` }),
    Object.freeze({
        label: 'Anchor Tx Block',
        key: 'block_index_doge',
        render: (row, index, { coin }) => present(row.block_index_doge)
            ? <a href={`/${dogeCoin(coin)}/block/${encodeURIComponent(row.block_index_doge)}`}>
                {int(row.block_index_doge)}
            </a> : DASH,
    }),
    Object.freeze({ label: 'Size', key: 'archive_b64_length', render: (row) => number(row.archive_b64_length) }),
    Object.freeze({ label: 'Status', key: 'status', render: (row) => statusBadge(row.status) }),
]);

function ArchiveChunks({ anchor, coin }) {
    const chunks = Array.isArray(anchor?.chunks) ? anchor.chunks : [];
    if (chunks.length === 0) {
        return <p className={styles.empty}>No sibling chunks are recorded for this batch.</p>;
    }
    return (
        <div className={styles.chunks}>
            <p>{chunks.length} chunk{chunks.length === 1 ? '' : 's'} recorded for this batch:</p>
            <DataTable
                columns={CHUNK_COLUMNS}
                context={{ coin }}
                currentRow={(row) => present(row.action_index) && present(anchor.action_index)
                    && String(row.action_index) === String(anchor.action_index)}
                rowKey={(row, index) => row.action_index ?? index}
                rows={chunks}
            />
        </div>
    );
}

export function AnchorArchiveCard({ data, coin }) {
    if (!anchorHasArchive(data, coin)) return null;
    const archive = anchorArchiveRow(data) ?? data;
    const form2 = present(archive.row_root) && present(archive.row_count);
    const title = <span className={styles.title}><Archive aria-hidden="true" /> Match Archive</span>;
    return (
        <Card className={styles.card} title={title}>
            <SheetRows rows={archiveRows(archive, coin)} />
            {!form2 ? <ArchiveChunks anchor={data} coin={coin} /> : null}
        </Card>
    );
}

export function AnchorDetailHeader({ data, coin, model }) {
    return (
        <>
            <DetailHeader model={model} coin={coin} />
            <AnchorArchiveCard data={data} coin={coin} />
        </>
    );
}
