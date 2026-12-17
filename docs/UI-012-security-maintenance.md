# UI-012 — dependency security maintenance

## Baseline

The accepted UI-011 source was `bf34bbc6ea925e880d52567db60a0c7d39852338`, merged into main at `56d598fa8600411851c37cd963ad9f81de2f29fd`. CI run 19 passed cumulative UI-001–011 acceptance. The npm audit reported 11 development dependency entries (2 critical, 9 moderate) and no runtime entries. Counts describe npm's package-level advisory inventory, not distinct defects.

This phase is intentionally limited to build/lint dependency maintenance, lockfile reproducibility, and regression verification. No application source, database schema, Supabase migration, authentication, permission, or business logic changes are included in this maintenance commit.

The compatible npm resolver selected Vite 8.4.4 (was 8.3.6), ESLint 10.17.0 (was 10.14.0), typescript-eslint 8.76.0 (was 8.72.1), cross-spawn 7.1.2 (was 7.0.6), and minimatch 11.0.13 (was 10.2.6). All changed lockfile package records are development-only; every runtime package record and runtime declaration is unchanged. The local resolution reported zero known npm advisories. The direct development dependency lower bounds now match those reviewed versions. Exact-head CI must independently verify the committed lockfile.

## Acceptance criteria

- Resolve compatible patched dependency versions without forced breaking upgrades. Preserve runtime dependency declarations and the installed runtime dependency graph.
- Install from the committed lockfile using `npm ci` on Linux and Windows; fail the CI audit if any known npm advisory remains, including development tools.
- Verify ESLint configuration can load, production builds compile, and synthetic scheduling fixtures are absent from production assets.
- Run all cumulative UI-001–011 browser and data regression tests against isolated fixture data. Verify the exact-head Vercel preview and obtain owner acceptance before merging to main.
- Do not use production customer records, send staff invitations, revoke actual access, charge payments, or change live data during automated checks.

## Remaining operational acceptance

A successful fixture regression and static route response do not prove live authenticated workflows. With authorized test identities and disposable data, an owner and manager should manually verify sign-in/out, role restrictions, invitation lifecycle, profile/avatar upload, POS connection settings, and existing inventory/order flows. Use non-charge test payment fixtures only. Never expose Vite's development server to an untrusted network. The production app requires no calendar, support-ticket, or uptime backend to be enabled in this maintenance phase; keep unavailable integrations disabled.

Advisory references: [Vite GHSA-p4f5-76q4-ffq7](https://github.com/advisories/GHSA-p4f5-76q4-ffq7), [cross-spawn GHSA-w3gc-668g-rf8f](https://github.com/advisories/GHSA-w3gc-668g-rf8f), [minimatch GHSA-g3hv-75wg-m249](https://github.com/advisories/GHSA-g3hv-75wg-m249), [minimatch GHSA-c859-jr93-m5j4](https://github.com/advisories/GHSA-c859-jr93-m5j4).
