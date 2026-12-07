/*********************************************************************
 *
 * Copyright © 2025–2026 Dankest, LLC
 * Based on XChain Platform by Dankest, LLC – https://dankest.llc
 *
 * SPDX-License-Identifier: AGPL-3.0-or-later
 *
 * This file is part of XChain Platform. Licensed under the GNU Affero
 * General Public License v3.0 or later; see LICENSE.md. A commercial
 * license (without AGPL source-disclosure terms) is available -
 * contact legal@dankest.llc.
 *
 **********************************************************************
/** @type {import('@stryker-mutator/api/core').PartialStrykerOptions} */
import { siblingSpecs } from "./sibling_specs.mjs";
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const PROJECT_ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..', '..');
process.env.XCHAIN_SIBLING_ROOT ||= path.dirname(PROJECT_ROOT);

export default {
  mutate: [
    'src/lib/utility.js',
    // src/db/index.js is the composition root left after proposal B; the
    // queries it used to hold live in these split directories now, so the
    // facade alone would leave every extracted method unmutated.
    'src/db/**/*.js',
    'src/XChainExplorer.js',
    'src/config.js',
    '!src/content/**',
    '!src/ssl/**',
    '!src/coin-config/**'
  ],
  // xchain-vm is gitignored and, in a worktree checkout, arrives as a symlink
  // outside the sandbox root; Stryker's plain copyFile cannot follow it into a
  // directory and aborts the whole run before any mutant executes. Nothing
  // under it is mutated (it is not in the `mutate` list above), so excluding
  // it from the sandbox copy costs no coverage.
  ignorePatterns: ['xchain-vm'],
  // This project ships no TypeScript and no `// @ts-check` file, so there is no
  // type error for Stryker's default `// @ts-nocheck` injection to guard
  // against. Left at its default, that injection rewrites every HTML file's
  // inline <script> content too (default pattern covers `src/**/*.html`),
  // which lands inside the page markup list_page.js composes and breaks
  // test/unit/render/list_page_composition.test.js on the ready-block regex.
  disableTypeChecks: false,
  plugins: ['./test/mutation/mocha12_plugin.mjs'],
  testRunner: 'mocha',
  mochaOptions: {
    spec: ['test/unit/**/*.test.js'],
    // Tests that assert on SOURCE TEXT rather than behaviour. They read a src
    // file off disk and grep it (for a render-branch list, for route ordering),
    // so under Stryker they read the instrumented sandbox copy and fail on
    // every run including the dry run, taking the whole run down with them.
    //
    // Dropping them costs no mutation signal by construction: a test that never
    // executes the code cannot kill a mutant of it. They still guard the real
    // tree under `npm test`.
    ignore: [...new Set([
      // Every spec that needs a sibling xchain-* checkout, directly or through a
      // support file, found at load time by sibling_specs.mjs; the sandbox has no
      // sibling beside it, so a new such test must not reopen the dry-run failure.
      ...siblingSpecs(),
      'test/unit/action_detail/action_manifest_conformance.test.js',
      'test/unit/protocol/consensus_primitive_conformance.test.js',
      'test/unit/mirror/hub_mirror_client_conformance.test.js',
      'test/unit/icons/fontawesome_icons.test.js',
      'test/unit/http/jsonrpc_body_guard.test.js',
      'test/unit/http/openapi_coverage.test.js',
      'test/unit/http/openapi_specs/decoder_health_values.test.js',
      // Same source-text-reads-the-sandbox-copy failure as the six above, newly
      // reached now that the mutate globs cover every src/db/** file: both walk
      // every module under src/db/ off disk and parse class bodies with a
      // regex. Stryker's instrumented copy reprints each file, so a nested `if`
      // can land at the 4-space column the regex treats as a class-body method,
      // and the parse finds phantom methods named "if".
      'test/unit/db/core/db_prototype_install.test.js',
      'test/unit/db/core/db_reader_composition.test.js',
      'test/unit/db/guards/ping_empty_pool_guard.test.js',
      // Resolves its sibling-repo path as `../..` from its own test file, which
      // lands on the real platform root when mocha runs from the checkout but on
      // Stryker's `.stryker-tmp/sandbox-*` directory when it runs from the
      // sandbox, so the sibling xchain-indexer checkout it needs is never there.
      // Unrelated to which files are mutated; every mutate target hits this the
      // same way, not only the newly-added src/db/** ones.
      'test/unit/mirror/hub_mirror_bridge_tables.test.js',
      // Resolves the sibling xchain-hub checkout relative to its own test file,
      // which lands on Stryker's `.stryker-tmp/sandbox-*` directory when mocha
      // runs from the sandbox, where the sibling is absent and
      // XCHAIN_REQUIRE_SIBLINGS=1 turns that into a failure in the dry run.
      // Unrelated to which files are mutated.
      'test/unit/config/coins_conformance.test.js',
      // Every remaining unit test that resolves a sibling checkout through
      // test/helpers/sibling_checkout.js. Each one reaches its sibling relative
      // to its own file, which lands inside `.stryker-tmp/sandbox-*` where no
      // sibling exists, so under XCHAIN_REQUIRE_SIBLINGS=1 the dry run fails.
      // vm_query.test.js is listed instead of its support/consensus.js, which
      // is a required helper and not a spec file: that helper needs the
      // xchain-documentation protocol constants for the size-cap parity check.
      'test/unit/contract/vm_query.test.js',
      'test/unit/db/core/db_reorg_real_ddl.test.js',
      'test/unit/db/mempool/db_mempool_address_case.test.js',
      'test/unit/http/contract_state_proof.test.js',
      'test/unit/http/locked_balance_proof.test.js',
      // Further specs that need a sibling checkout, some only through a
      // support/ helper: explorer_checkpoints.test/support/parity.js loads
      // xchain-sdk/src/checkpoint.js, which the sandbox lacks.
      'test/unit/explorer/explorer_checkpoints.test.js',
      'test/unit/contract/contract_introspect.test.js',
      'test/unit/http/proof_server.test.js',
      'test/unit/ws/schema_version_client.test.js',
      'test/unit/repo/sibling_coverage.test.js'
    ])]
  },
  reporters: ['html', 'json', 'clear-text', 'progress'],
  htmlReporter: {
    fileName: 'reports/mutation/index.html'
  },
  jsonReporter: {
    fileName: 'reports/mutation/results.json'
  },
  thresholds: {
    high: 90,
    low: 80,
    break: null
  },
  concurrency: 4,
  timeoutMS: 30000,
  timeoutFactor: 1.5,
  tempDirName: '.stryker-tmp',
  cleanTempDir: 'always'
};
