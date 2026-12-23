# Árbol de Linux · `linux-tree`

Explore the Linux distribution family tree as a 3D sky: one kernel, 61 nodes and
62 lineage edges, every star carrying its distro logo. Selecting a star stages
its direct parents above and its direct children below, with solid-arrow
connectors for parents and dashed-arrow connectors for children, while the
lineage tree sidebar keeps all 61 nodes one click away. The whole site is
bilingual Spanish/English.

- **Live (production, after approval):** <https://arboldelinux.pages.dev>
- **Prototype preview:** <https://prototype.arboldelinux.pages.dev>
- **Repo:** <https://github.com/rmonteseba/linux-tree>

> Prototype status (v0.2, December 2026). The data is a curated selection of 60
> projects plus the kernel node, not an exhaustive census. Sources and method:
> `/fuentes/` (ES) and `/en/sources/` (EN).

## Routes

| ES | EN | Description |
| --- | --- | --- |
| `/` | `/en/` | Primary 3D star sky (Three.js, loaded only here). |
| `/directorio/` | `/en/directory/` | Static directory of all 61 pages grouped by family; also the no-WebGL fallback. |
| `/distro/<id>/` | `/en/distro/<id>/` | One static page per node (61 × 2): summary, context, lineage, direct derivatives, related branches, sources. |
| `/fuentes/` | `/en/sources/` | Method, selection criteria, line-reading key, references, advertising and indexing notes. |
| `/privacidad/` | `/en/privacy/` | Privacy notice. |
| `/404.html` | — | Bilingual static not-found page. |
| `/data/registry.json` | — | Downloadable bilingual registry (language-neutral data endpoint). |

Every HTML route has its own `lang`, canonical URL, `es` / `en` / `x-default`
`hreflang` alternates and an in-page language switch. Detail pages alternate at
the same node in the other language.

**Archived 2D map (December 2026).** The old interactive 2D SVG map was retired
when the 3D sky became the home page. Its source lives in Git history (last
complete version in commit `fd12502`); `/estrellas/` and `/en/stars/` now 301
redirect to `/` and `/en/` through `public/_redirects`.

## 3D sky behaviour

- **Reading the diagram:** parents sit above the focus on a solid cream line with
  an arrow entering the focus; direct children sit below on dashed era-coloured
  curves with an arrow into each child. Up to 4 parents / 8 children are staged
  on desktop (3 children in one row on phones); grandchildren and deeper
  generations are intentionally not drawn — use the sidebar tree. The
  bottom-left legend repeats the line key.
- **Hierarchy:** the focused star is the largest and front-most; parents and
  children are smaller and dimmer. The selected star opens the HUD card linking
  to its localized page.
- **Perspective is preserved:** clicking a star, a parent or a sidebar row
  re-stages the lineage in place and **never moves the camera**; whatever orbit
  or zoom the visitor chose stays.
- **Sidebar tree:** all nodes with era dots and years, expands ancestors on
  focus, jumps to any sibling/deep node and resets to the kernel. Open by default
  on desktop, a drawer on phones (`ÁRBOL` / `Tree`).
- **Deep links:** `?node=<id>` focuses that node on load (e.g. `/?node=debian`,
  `/en/?node=fedora`); focus changes update the query string via
  `history.replaceState`.
- **Logos:** `public/logos/<id>.png` — 61 normalized 128×128 PNGs, provenance in
  `public/logos/manifest.json`. Dark or sparse transparent marks get a warm
  badge behind them automatically; a missing future logo falls back to a
  two-letter monogram.
- **Robustness:** `prefers-reduced-motion` respected; a WebGL/registry failure
  links to the static directory. Three.js is bundled only in the sky route.

## Stack

- [Astro 7](https://astro.build) static output (`build.format: "directory"`),
  zero client framework; the sky is plain TypeScript + Three.js + an SVG overlay.
- `@astrojs/sitemap` for `/sitemap-index.xml` (131 URLs, ES + EN).
- Self-hosted fonts via Fontsource: Space Grotesk Variable, Instrument Sans
  Variable, IBM Plex Mono.
- Build-time registry validation in `src/lib/registry.ts`: unique ids, existing
  parents, no self-parents and four non-empty prose fields in both languages.
- Hand-written CSS with custom properties; hosting: Cloudflare Pages (static).

## Local development

Requirements: Node `>= 22.23.4` (`.nvmrc` pins 24) and npm `>= 9.6.5`.

```bash
npm ci
npm run dev       # http://localhost:4321
npm run check     # astro check (types + templates)
npm run build     # static output in dist/ (131 pages)
npm run preview   # serve the build locally
```

## Project layout

```text
src/
  data/registry.json       # single source of truth, bilingual (61 nodes)
  lib/registry.ts          # typed accessors, eras, families, chain/related, validation
  lib/i18n.ts              # localized paths and common UI strings
  pages/
    index.astro            # 3D sky (ES)           en/index.astro # 3D sky (EN)
    directorio.astro       # directory (ES)        en/directory.astro # directory (EN)
    distro/[id].astro      # fichas (ES)           en/distro/[id].astro # fichas (EN)
    fuentes.astro          # sources (ES)          en/sources.astro # sources (EN)
    privacidad.astro       # privacy (ES)          en/privacy.astro # privacy (EN)
    404.astro              # bilingual not-found page
    data/registry.json.ts  # static /data/registry.json endpoint
  components/
    StarMapPage.astro      # sky shell, localized copy, HUD/sidebar/card
    DistroArticle.astro    # shared bilingual ficha template
    DirectoryPage.astro    # shared bilingual directory
    SourcesPage.astro      # shared bilingual sources/method
    PrivacyPage.astro      # shared bilingual privacy
    SiteHeader.astro / SiteFooter.astro / AdSlot.astro / Icon.astro
  scripts/stars.ts         # Three.js scene, screen-space staging, SVG edges
  styles/star.css          # sky UI;  article.css  # article/directory pages
  layouts/BaseLayout.astro # head, canonical, hreflang, OG/Twitter, JSON-LD, AdSense
  styles/global.css        # shared tokens and legacy base styles
public/
  logos/                   # 61 PNGs + manifest.json
  _redirects               # /estrellas/ -> /, /en/stars/ -> /en/
  robots.txt, _headers, og.png, icons, site.webmanifest
docs/registry.md           # registry contract for the future discovery engine
```

### Editing the data

Append a node to `src/data/registry.json` with a stable `id`, `parents`, links,
logo path and `es`/`en` blocks for `tagline`, `summary`, `history` and `why`.
Save its logo at `public/logos/<id>.png` and add provenance to
`public/logos/manifest.json`. The build validates the registry; the 3D sky, the
static directory, both language trees and all 122 detail pages are generated
from it with no renderer changes. See `docs/registry.md` for invariants.

## Environment variables

Copy `.env.example` to `.env` for local overrides. None are secrets; never commit
`.env`.

| Variable | Required | Purpose |
| --- | --- | --- |
| `SITE_URL` | no (defaults to `https://arboldelinux.pages.dev`) | Canonical origin for Astro, sitemap and JSON-LD. |
| `PUBLIC_ADSENSE_CLIENT` | no | AdSense publisher ID (`ca-pub-…`); adds the AdSense script site-wide. |
| `PUBLIC_ADSENSE_SLOT` | no | Responsive slot. A live unit renders only when **both** AdSense values exist; otherwise `AdSlot.astro` shows a localized inert placeholder. |
| `GOOGLE_SITE_VERIFICATION` | no | Search Console verification meta tag. |

Cloudflare API token and account ID live in the operator environment only.

## Advertising and consent

Ad slots exist on the detail and sources pages and are **inert by default** (no Google scripts, localized “Publicidad” / “Advertising” label). Before enabling ads: get AdSense approval for the domain,
create a responsive unit, set both variables at build/deploy, add a certified CMP
for EEA/UK traffic, update `/privacidad/` + `/en/privacy/`, and keep the ad
labels. Do not put units above primary sky controls or inside the HUD card.

## SEO and Google Search Console

In place: canonical URLs, per-page titles/descriptions in the right language,
Open Graph/Twitter image (`/og.png`, 1200×630), JSON-LD, `robots.txt`,
`sitemap-index.xml` with 131 URLs, `hreflang` alternates, static HTML detail
pages and a static directory. After the production deploy is approved: verify
the property in Search Console, set `GOOGLE_SITE_VERIFICATION`, rebuild/redeploy,
submit the sitemap and inspect `/`, `/en/`, a few `/distro/<id>/` +
`/en/distro/<id>/` pairs and `/en/`. Do not submit preview URLs.

## Deploy (Cloudflare Pages)

There is **no push-to-main deploy workflow**: merging changes `main` only. CI
runs `npm ci`, `npm run check`, `npm run build` on every PR and on `main`.
Production deploys are manual from a clean `main` after explicit approval.

```bash
npm ci && npm run check && npm run build
npx --yes wrangler@4 pages deploy dist --project-name arboldelinux --branch main
```

- Production: `https://arboldelinux.pages.dev` (`main`).
- Preview: same command with `--branch prototype` →
  `https://prototype.arboldelinux.pages.dev` (review only, never submit it to
  Search Console).
- Verify a deploy by probing HTML, `/sitemap-index.xml`, `/og.png`,
  `/robots.txt`, one `/distro/<id>/`, one `/en/distro/<id>/`, and the legacy
  `/estrellas/` → `/` 301 redirect.
- Never add internal notes, QA scripts or screenshots to `dist/` or the repo.

## Verification (v0.2, December 2026)

- `npm run check` — 0 errors, 0 warnings, 0 hints. `npm run build` — 131 pages.
- Local Playwright/Chromium QA (not committed): sky ES/EN desktop 1440×900,
  1024×768 and phones 390×844 / 412×915: parent labels and connectors, children
  labels, no label/HUD overlaps, 0 console errors.
- Camera persistence: after orbiting, refocusing a star leaves its label at the
  same screen position (0 px shift); clicking a parent star refocuses it
  (`Fedora → Red Hat Linux → Linux`) without moving the camera.
- Link/language audit over all 131 built pages: every page has `html lang`,
  canonical and `es` / `en` / `x-default` alternates; no English body link
  points outside `/en/` and no Spanish body link points into `/en/` except the
  language switch.
- Deep links `?node=<id>` verified in both languages; in-page focus updates the
  query string; static routes and the bilingual 404 return 200 locally.

## Known limitations / next steps

- **Curated data**, not exhaustive; dates/relations are documented on the
  sources pages and corrections need a cited issue/PR.
- **Ads are placeholders** (no AdSense account, CMP or `ads.txt`).
- **Search Console not configured** until production deploy + owner token.
- **No committed automated tests**; the QA harness is local. Porting it to a
  Playwright suite and CI job is a candidate follow-up.
- **Legacy 2D CSS remains in `global.css`**; only unused styling weight, no 2D
  route is generated.
- No custom domain, analytics, comments or newsletter.

## License and content

Source code belongs to the Árbol de Linux project. Distribution names and logos
belong to their respective projects; the site links to official sites and
Wikipedia for research and attribution.
