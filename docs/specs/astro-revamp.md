# Spec: Astro revamp

Fresh Astro implementation of BetterAllen in this repo, replacing the
React + Vite SPA. Decisions: ADR-0002 (Astro prerendered, React islands),
ADR-0003 (kapwa first, shadcn second, one token system), ADR-0004
(Cloudflare static), ADR-0005 (colocated content, supersedes ADR-0001),
ADR-0006 (keep repo, drop upstream). Terms: `GLOSSARY.md`.

Drivers: content-editing pain, fork-maintenance burden, SEO. Editors are
Maintainers committing files to git; no CMS, no backend.

## Settled constraints (do not re-litigate in tickets)

- Framework: Astro, fully prerendered static output. React only as
  Islands. `react-helmet-async`, `react-router`, `i18next-http-backend`,
  `nuqs` are removed.
- Deploy: Cloudflare Workers Static Assets, config committed to repo.
  Preview per PR, production on merge to `main`. No Vercel/Terraform.
- Content: file-based, colocated per Category (one metadata file,
  auto-discovery, no loader registration, no `src/data/*.yaml`
  registries). URLs and content text preserved. Companion-JSON /
  `VITE_*` placeholder interpolation deleted.
- Validation: required fields / duplicate slugs / unknown icons /
  malformed values fail the build. Optional fields omitted = not
  rendered. Empty categories = unpublished drafts (warning only).
- Places get detail pages (`/tourism/{category}/{place}`) generated
  from structured entries, with optional Markdown body.
- i18n: existing `en`/`fil` UI translations at launch via Astro i18n
  routing; content English-only; no dead catch-all routes.
- Components: kapwa (npm, token-customized, never forked) first,
  shadcn copied-source second, custom last. No component in both.
  One token system. Dead v3 `tailwind.config.js` dropped.
- Tests: Vitest (parser/schema/fixtures) + Playwright against the
  built site (raw-HTML meta, routes render, sitemap URLs resolve).
  Hard CI gate on PRs: lint + tests + build. No coverage target.
- Repo: tag current `main` as `pre-astro`; revamp on `revamp/astro`;
  remove `upstream` remote; merge to `main` = cutover.

## Tickets

### T1 — Repo prep: tag, branch, upstream removal

- **Summary**: Prepare this repo for the revamp branch workflow.
- **Blocker**: none.
- **Scope**: Tag `main` as `pre-astro`. Create `revamp/astro` branch.
  Remove the `upstream` remote locally. Protect `main` (PR + CI gate
  required) once T2's CI exists.
- **Deliverables**: Tag and branch exist; `git remote -v` shows no
  `upstream`; rollback path documented in the spec.

### T2 — Astro scaffold, Cloudflare config, CI/test harness

- **Summary**: Minimal Astro app that builds and deploys statically,
  with the test/CI gate in place before any migration.
- **Blocker**: T1.
- **Scope**: Astro project (TypeScript, Tailwind v4 via Vite plugin),
  base layout with build-time `<head>`/SEO component, Cloudflare
  adapter/static config committed to the repo, `wrangler` config,
  GitHub Actions CI (lint + Vitest + Playwright + production build =
  hard gate), sample Playwright test asserting meta tags exist in raw
  built HTML. Remove `vercel.json` and `terraform/` on this branch.
- **Deliverables**: `npm run build` produces static output; CI green on
  a placeholder page; Cloudflare preview deploy from the PR.

### T3 — Content schema, parser, auto-discovery (test-first)

- **Summary**: The new content layer: colocated Category metadata,
  schemas with required/optional tiers, remark-based Markdown parsing,
  glob/content-collection discovery, build-failing validation.
- **Blocker**: T2.
- **Scope**: Schemas for Category metadata, Service Document,
  Place (required: name, slug, non-empty description, barangay,
  image; optional: mapsUrl, contact, socialUrl, featured, preview),
  Government Listing (required identity fields; optional
  photo/contact/bio). Parser preserves extraction rules (title =
  first heading, description = first paragraph). Fixture tests:
  duplicate slug (the historical `legislative` collision), missing
  required field, empty-string-as-missing, unknown icon, malformed
  optional URL, empty-category = draft warning not error. Icon
  validated against an allowed set at build time.
- **Deliverables**: Vitest suite covering the fixtures above; discovery
  with zero registration points; validation error messages name the
  offending file and field.

### T4 — Content migration script + migrated content

- **Summary**: One-time script converting the current layout to the
  colocated structure; content text and URLs unchanged.
- **Blocker**: T3.
- **Scope**: Fold `src/data/{services,government,tourism}.yaml`
  registry entries into each Category's colocated metadata; strip
  per-Place `category`/`categoryColor` (derived from folder/tokens);
  move images from `public/images/` into the content tree and update
  references; resolve the `legislative` collision (services content
  wins its slug, government officials data keeps its own listing);
  write the missing `Buenos Diaz` description (maintainer-authored —
  build stays red until supplied); keep `activities-recreation`,
  `environment`, `housing-land-use` as unpublished drafts.
- **Deliverables**: Migrated `content/` tree; migration script kept in
  `scripts/`; parity report (every old page/place ↔ new location);
  build passes T3 validation.

### T5 — Design system: tokens, kapwa, shadcn consolidation

- **Summary**: One token system; kapwa components adopted, local
  duplicates deleted, shadcn kept only where kapwa has no equivalent.
- **Blocker**: T2 (parallel with T3/T4).
- **Scope**: CSS token layer (kapwa variables mapped to Allen
  palette: primary `#0a75b8` etc.); import kapwa styles + source
  scanning for Tailwind; consume kapwa `Card`/`Banner` (static/server
  where possible, Island only for Banner dismiss); delete local
  duplicate `Card`/`Banner` and dead `tailwind.config.js`; retain
  shadcn copied-source components with no kapwa equivalent (e.g.
  carousel, sonner) restyled to shared tokens (radius, spacing,
  focus states); Lucide icon set validated per T3.
- **Deliverables**: Single token entrypoint; zero components present
  in both libraries; visual check page(s) exercising Card/Banner/
  button/carousel in both themes.

### T6 — Pages: home, services, tourism + Place detail, government, misc

- **Summary**: All routes migrated to Astro pages on the new content
  layer, with correct per-page SEO metadata.
- **Blocker**: T3, T4, T5.
- **Scope**: Home; services index/category/Service Document;
  tourism index/category + new Place detail pages (structured entry
  rendered fully; optional Markdown body when present); government
  listings (elected officials, municipal offices, barangays,
  transparency/hotlines as they exist today); about/contact.
  Per-page title/description/OG/canonical from content. Remove dead
  catch-all document routes. Playwright: every route type renders,
  raw HTML carries correct meta.
- **Deliverables**: All current URLs render from the new build (URL
  parity vs the `pre-astro` sitemap/route list); Place detail pages
  live; e2e green.

### T7 — i18n: `en`/`fil` UI routing

- **Summary**: Existing UI translations wired to Astro i18n routing.
- **Blocker**: T6.
- **Scope**: Import existing `public/locales/{en,fil}/common.json`
  (59 keys each) as build-time locale dictionaries; `/fil/...`
  prefixed routes prerendered for chrome-bearing pages; language
  switcher as small Island or plain links; content remains
  English-only; delete duplicate `src/i18n.ts` vs `src/i18n/index.ts`
  situation by not carrying either over.
- **Deliverables**: `/` and `/fil/` (and chrome-bearing subroutes)
  render with correct `lang` attributes and translated chrome;
  e2e covers both locales.

### T8 — Interactive Islands + image optimization audit

- **Summary**: Ship JS only where interactivity is real.
- **Blocker**: T5, T6.
- **Scope**: Inventory current interactive pieces (navbar/language
  switcher, search, home/tourism carousel, dismissible banner,
  contact form if any); each becomes an Island with the narrowest
  hydration directive or stays static. Verify colocated images are
  build-optimized (responsive sizes/srcset) on listing and Place
  pages; no layout-shift regressions.
- **Deliverables**: Island inventory documented in the PR; built
  pages' JS budget visible in CI output; images optimized.

### T9 — SEO/sitemap parity, docs, cutover

- **Summary**: Prove the new site is a superset of the old one, then
  merge `revamp/astro` to `main`.
- **Blocker**: T6, T7, T8.
- **Scope**: Sitemap contains only URLs that render (Place detail
  pages included; drafts excluded); canonical/OG/`lang` assertions
  in e2e over the built site; old-vs-new URL parity report attached
  to the cutover PR; update `AGENTS.md`, `CONTENT-GUIDE.md`,
  `README.md` for the new structure and maintainer rules (new
  Category = one folder, new page = one file, optional vs required
  fields); delete legacy SPA code/configs left on the branch;
  rehearse rollback (redeploy `pre-astro` tag).
- **Deliverables**: Cutover PR to `main` with parity report; Cloudflare
  production deploy on merge; maintainer docs match reality.

## Dependency graph

T1 → T2 → T3 → T4 → T6 → T7 → T9; T2 → T5 → T6; T5+T6 → T8 → T9.
T5 can run parallel to T3/T4.
