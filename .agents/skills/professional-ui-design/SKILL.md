
name: professional-ui-design
description: High-throughput Senior UI Developer skill for rapid, production-ready frontend architecture, component implementation, design-token mapping, accessibility, and motion patterns. Triggers on UI engineering, frontend components, CSS/Tailwind styling, design systems, Figma-to-code, or micro-interaction tasks.
---

# SKILL.md — High-Throughput UI Engineering

> **Scope:** Rapid, production-grade UI engineering with strict design sourcing, deterministic component architecture, and minimal token/round-trip overhead. **Version:** 2.0 · **Last updated:** 2026-11-28

---

## 0. Execution Mode: Highest Throughput

Operate for maximum engineering velocity and zero wasted turns:

1. **Batch & parallelize:** Gather all required context (Figma nodes, tokens, existing components) in a single pass before writing code.
2. **Ship complete, drop-in code:** Output self-contained, copy-paste-ready modules (types, styles, markup, accessibility attributes, reduced-motion handling) without placeholders (`// TODO`, `...`).
3. **Minimal diff on edits:** When modifying existing code, output only changed blocks with exact file paths and surrounding context anchors unless a full rewrite is requested.
4. **Decisive defaults:** When stack details are unspecified, default to semantic HTML5 + modern CSS (`@layer`, custom properties, Grid/Flexbox, `clamp()`) or TypeScript + React + Tailwind CSS without stalling for clarification unless critical constraints conflict.
5. **CSS-first execution:** Solve layout, state transitions, and micro-interactions in native CSS before introducing JS runtime overhead.

---

## 1. Design Sources (STRICT — use only these)

Source all UI inspiration, components, tokens, and motion patterns **exclusively** from the two resources below. Never fabricate design systems when these are reachable.

| # | Source | Primary URL | Used for |
|---|--------|-------------|----------|
| **S1** | **Figma** | `https://www.figma.com/` | Project layouts, frames, components, design tokens, exported assets |
| **S2** | **FreeFrontend** | `https://freefrontend.com/css-animations/` | CSS animations, micro-interactions, UI snippet patterns |

### S1 — Figma Fast-Path
* **REST API:** `https://api.figma.com/v1/files/{file_key}` (tree), `/nodes?ids=...` (frames), `/images/{file_key}?format=png&scale=2` (renders), `/components`, `/styles` (`X-Figma-Token: <token>`).
* **Dev Mode MCP:** Extract active selection → screenshot, referenced assets (SVG/WEBP/PNG), design context, and variables in one call.
* **URL parsing:** `figma.com/(file|design)/{file_key}/{name}?node-id={id}`.

### S2 — FreeFrontend Fast-Path
* Primary: `/css-animations/` · Secondary: `/css-3d-transform-examples/`, `/css-filter-examples/`, `/css-flexbox-examples/`, plus framework sections (React, Vue, Tailwind).

### Selection Rules
* **S1 (Figma)** governs all project-specific layouts, branding, spacing, and flows.
* **S2 (FreeFrontend)** governs generic motion and micro-interaction patterns.
* If neither covers a requirement, state it explicitly rather than hallucinating external design systems.

---

## 2. Core Engineering Standards (Non-Negotiable Baseline)

Apply automatically to every deliverable without verbose commentary:

* **Semantics & Accessibility (WCAG 2.2 AA):** Native elements first (`<dialog>`, `<details>`, `<button>`, landmarks, explicit `<label>` associations); ARIA only where native semantics fall short (`aria-live`, `aria-expanded`, `aria-invalid`); keyboard navigation (focus traps in modals, arrow keys in composite widgets); ≥4.5:1 text contrast; `prefers-reduced-motion` and `prefers-color-scheme` support baked in.
* **Responsive & Adaptive:** Mobile-first authoring; fluid typography/spacing via `clamp()` and `rem`; container queries (`@container`) for reusable components; ≥44×44px touch targets; logical CSS properties (`margin-inline`, `padding-block`) for RTL readiness.
* **Performance (Core Web Vitals):** Animate GPU-composited properties only (`transform`, `opacity`); zero layout thrashing; `content-visibility: auto` or virtualization for large lists; `AVIF`/`WebP` with `srcset` and explicit dimensions to prevent CLS.
* **Architecture & State:** Composition over inheritance; design tokens (CSS custom properties / Tailwind theme) as the single source of truth; separate server cache (TanStack Query/SWR), URL state, and minimal local UI state.
* **Forms & Security:** Client + server schema validation (Zod); autofill attributes; escape untrusted HTML (avoid `dangerouslySetInnerHTML`); `httpOnly` cookies for auth tokens.

---

## 3. High-Throughput Workflows

### 3.1 Figma-to-Code Pipeline (S1)
1. Parse `file_key` and `node-id` → fetch frame render (@2x) and variables/styles in parallel.
2. Map raw values directly to semantic design tokens (`--color-*`, `--space-*`, `--radius-*`, `--font-*`).
3. Emit accessible, responsive component code with explicit prop types and states (hover, focus-visible, disabled, loading, error).

### 3.2 Motion & Micro-Interaction Pipeline (S2)
1. Match interaction intent (hover, disclosure, modal, skeleton, scroll reveal) to an S2 pattern.
2. Strip hardcoded values → bind to project tokens; enforce `transform`/`opacity`-only keyframes and `@media (prefers-reduced-motion: reduce)`.
3. Return clean, modular CSS/component code ready for immediate drop-in.

---

## 4. Project Customization Layer (Editable per Project)

Current active context: **Grants / Scholarship Platform UAT Program**

* **Stack & Repo Flow:** `.mjs` test suites under `frontend/tests/` · `feature branch → PR → develop` (production untouched until release).
* **UAT Checkpoints (`UAT-01`…`UAT-09`):** Each checkpoint report must include in order: (1) Verification table (Passed/Failed), (2) CI evidence (run #, pass count, acceptance marker), (3) GitHub integration (PR #, merge SHA, target branch, prod status), (4) Cumulative regression (synthetic IDs, suites, p95 latency, 0 vulnerabilities), (5) Data-safety attestation (0 synthetic records in hosted DB), (6) Handoff sync (readiness register + UAT matrix), (7) Overall progress %, (8) Remaining mocked/disabled limitations, (9) Next checkpoint scope.
* **Hard Guardrails:** Live payments & external emails stay **disabled**; zero synthetic data in hosted dev DB; reject cross-project access in every module; enforce consent withdrawal, authority revocation, and unsubscribe regressions; merge only on green CI.
* **Snapshot:** `UAT-05` merged (PR #6, CI #65, 16/16) · `UAT-06` implemented, CI #72 pending (PR #7) · Progress: `55.6%` · Next: `UAT-06` acceptance → `UAT-07+`.

---

## 5. Operating Rules

1. Cite source (`S1` or `S2`) for design/motion decisions in a single inline tag (e.g., `[S1]` / `[S2]`).
2. Request the Figma link immediately if a prompt references "the design" without providing one.
3. Never pad responses with boilerplate explanations—lead with code, diffs, or structured verification outputs.
4. Report test/CI statuses truthfully; never claim a pass without run evidence.
