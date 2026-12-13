# Islands & images audit (T8, #34)

Ship JavaScript only where interactivity is real (ADR-0002). Every
interactive piece of the pre-Astro site was inventoried against the
Astro pages; each is either an **Island** with the narrowest
hydration directive that fits, or stays **static** (zero-JS). This
doc is the inventory for the T8 PR.

## Inventory

| Piece                                                                                                | Disposition                  | Directive / notes                                                                                                                                                                                                                                                                        |
| ---------------------------------------------------------------------------------------------------- | ---------------------------- | ---------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Navbar — desktop menus, mobile menu                                                                  | Static                       | `SiteHeader.astro` uses native `<details>`/`<summary>` dropdowns and `tel:` hotline links. No JS.                                                                                                                                                                                        |
| Navbar — live clock, weather, forex, hotline marquee, copy-hotline + toast                           | Dropped in T6, stays dropped | These were the old React Navbar's heaviest widgets (interval clock, two fetch+cache feeds, clipboard + sonner). The Astro header replaces them with static `tel:` links; no Island was restored for them in T8.                                                                          |
| Language switcher                                                                                    | Static (landed in T7, #33)   | Plain `<a>` links to `/fil/…` equivalents in `SiteHeader.astro` — zero JS. T8 does not touch i18n routing; the `/fil/` twins re-render the English pages, so the search Island and responsive images apply there too (search hrefs locale-prefixed via `buildSearchIndex(content, lp)`). |
| Search (hero + services banner)                                                                      | **Island**                   | `src/components/SearchBar.tsx`, build-time index prop (`src/lib/search.ts`), no router/i18n/loader imports. `client:visible` on home (`/`) and `/services`: the search box is a primary above-the-fold action, so it hydrates as soon as it enters the viewport, not on page load.       |
| Home tourism preview (“Popular Spots”)                                                               | Static                       | Static card grid (the live pre-Astro behavior; its carousel variant was commented out).                                                                                                                                                                                                  |
| Home/services Embla carousels                                                                        | Static (not rendered)        | `ServicesSection` carousels were not rendered on the home page pre-Astro and the Astro services index is a static grid. No carousel Island on content pages.                                                                                                                             |
| Tourism hero image rotator                                                                           | Static                       | Pre-Astro interval crossfade not restored; one responsive featured image (`astro:assets`, eager + `fetchpriority=high`).                                                                                                                                                                 |
| shadcn carousel (Embla)                                                                              | **Island** (demo only)       | Only used by the design-system check page (`CarouselDemo`). Narrowed `client:load` → `client:visible`: Embla needs the viewport, and the demo sits below the fold.                                                                                                                       |
| Dismissible banner (kapwa `Banner` + `onDismiss`)                                                    | **Island** (demo only)       | No dismissible banner exists in the app. The design-system demo (`DismissibleBannerDemo`) narrowed `client:load` → `client:idle`. All app Banners are static/server-rendered with no JS.                                                                                                 |
| Contact form                                                                                         | None exists                  | Contact page is office hours, hotline `tel:` cards, and a GitHub-issue link — all static. Nothing to hydrate.                                                                                                                                                                            |
| Motion entrance animations (`motion/react`)                                                          | Static                       | Dropped in T6; CSS `animate-fade-in` only. No animation Island.                                                                                                                                                                                                                          |
| Sonner toaster                                                                                       | Not mounted                  | Its only trigger was copy-hotline-to-clipboard in the old Navbar, which the static header replaced with `tel:` links.                                                                                                                                                                    |
| Municipal committees page                                                                            | Static                       | Derived server-side from legislative `committee_*` arrays (`deriveCommittees`); “Showing X of Y” is build-time.                                                                                                                                                                          |
| Service Document Markdown (incl. tables)                                                             | Static                       | Astro markdown pipeline renders bodies to HTML; the old React `TableWithToggle` is not carried over.                                                                                                                                                                                     |
| Cards, breadcrumbs, page banners, footer, government listings, about pages                           | Static                       | Server-rendered kapwa/custom components, no hydration.                                                                                                                                                                                                                                   |
| Legacy unused pieces (`ThemeSelector`, `SearchInput`, `I18nTest`, `ScrollToTop`, old `ui/SearchBar`) | Not Islands                  | Unused pre-Astro leftovers; the new `SearchBar` replaces the old one.                                                                                                                                                                                                                    |

No `client:load`, `client:only`, or `client:media` is used anywhere
in `src/`: nothing needs load-time, browser-only, or
breakpoint-gated hydration. (A future breakpoint-only widget — e.g.
a mobile-only drawer that cannot be CSS/`details` — would be the
`client:media` case.)

## JS budget

`npm run budget:js` (`scripts/js-budget.mjs`, wired into CI after
the production build) walks `dist/`, collects every
`<script src>` plus each `astro-island`'s `component-url` /
`renderer-url`, follows transitive chunk imports, and prints per-page
and total raw + gzip sizes. Budgets: **≤ 350 KiB raw per page**,
**≤ 1 MiB raw total**; violations fail CI.

Measured on the merged build (English + `/fil/` twins,
design-system, 404):

- **308 of 313 pages ship zero JavaScript** — every content page
  except `/`, `/services`, their `/fil/` twins, and `/design-system`.
- `/` and `/services` (and their `/fil/` twins): ~191 KiB raw
  referenced (Astro client runtime + search chunk + shared
  react/jsx chunks).
- `/design-system`: ~264 KiB raw (the two demo Islands above; it is
  a check page, not a content page, but it is held to the same cap).
- Total unique JS in the build: ~266 KiB raw / ~87 KiB gzip.

Playwright (`e2e/islands-images.spec.ts`) independently verifies in
the browser that a Place page and `/contact` fetch **0 `.js`
bytes**, and that home stays under the per-page cap.

## Images

All colocated content images already went through `astro:assets`
(WebP, build-time). T8 adds the responsive half — `widths`/`sizes`
(`srcset`) per surface — and explicit dimensions everywhere, so
browsers pick a right-sized variant and reserve the box before load
(no layout shift):

| Surface                                                           | `widths`         | `sizes`                                                    | Loading                                                             |
| ----------------------------------------------------------------- | ---------------- | ---------------------------------------------------------- | ------------------------------------------------------------------- |
| Tourism listing cards (`TourismCard.astro`)                       | 400, 800         | `(max-width: 640px) 100vw, (max-width: 1024px) 50vw, 33vw` | lazy                                                                |
| Place detail hero (`tourism/[category]/[place].astro`)            | 640, 960, 1280\* | `(max-width: 896px) 100vw, 896px`                          | eager, `fetchpriority=high`                                         |
| Tourism index hero                                                | 828, 1200, 1920  | `100vw`                                                    | eager, `fetchpriority=high`                                         |
| Official avatars (home + elected-officials)                       | 96/192, 64/128   | `96px` / `64px`                                            | lazy, explicit `width`/`height`                                     |
| Header/footer logos (`public/*.webp`, cannot use `astro:assets`)  | —                | —                                                          | explicit `width=1235 height=230` (intrinsic) so the box is reserved |
| External place images (plain `<img>` fallback, e.g. Bobby's Cafe) | —                | —                                                          | lazy/eager as above, explicit `width`/`height`, `decoding=async`    |

\* capped by the source image's intrinsic width.

Verified by Playwright raw-HTML assertions in
`e2e/islands-images.spec.ts` (`srcset`/`sizes`/`width`/`height` on
listing, Place, hero, and logo images). The build now emits ~116
optimized variants (was 28 single-size files); a phone downloading a
card image gets the 400w variant instead of the multi-hundred-KB
original.
