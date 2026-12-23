# Árbol de Linux · `linux-tree`

Interactive, zoomable, mobile-first map of the Linux distribution family tree
(1991–2026). One kernel becomes five eras, eight families and sixty projects:
pan across history, pinch or scroll to zoom, open any node for a short card,
and take a seven-chapter guided tour whose accent colour changes with each era.

The site copy and dataset are in Spanish; code, comments and docs are in English.

- **Live (production, after approval):** <https://arboldelinux.pages.dev>
- **Prototype preview:** <https://prototype.arboldelinux.pages.dev>
- **Repo:** <https://github.com/rmonteseba/linux-tree>

> Prototype status (v0.1, December 2026). The data is a curated selection of 60
> projects plus the kernel node, not an exhaustive census of every distribution.
> Dates and lineage are sourced from project sites and Wikipedia; see `/fuentes/`
> for selection criteria, edge types and references.

## What is inside

| Surface | Description |
| --- | --- |
| `/` | Cover/intro plus the SVG map: 9 family lanes (including the kernel), 5 era bands, 61 nodes and 62 lineage edges. Search (`/`), minimap, zoom controls, deep links (`/?node=debian`) and a 7-scene guided tour (`#story-open`). |
| `/distro/<id>/` | One static page per node: summary, history, "why it matters", lineage breadcrumb, children pills, official and Wikipedia links, permalink, sources. |
| `/fuentes/` | Methodology, selection criteria, relationship types, references and advertising/SEO notes. |
| `/privacidad/` | Privacy notice (no accounts/forms/analytics; AdSense only if activated, with consent). |
| `/404.html` | Static not-found page. |

The landing map is a **panorama**, not a root-only fit: wide screens anchor 1991
at the left edge and show the first decades across all lanes; phones centre on
the densest branching window (around 2006) and keep the era timeline visible.
In panorama mode lane headers, year ticks and the minimap step aside; any zoom
or pan brings them back (semantic zoom). At far zoom only major projects keep
labels; labels scale inversely so they stay readable. Manual zooming (wheel,
pinch, +/- buttons) stops at the panorama and the minus button disables there,
so the map never collapses into a tiny box; `Todo` and the final tour scene
remain the explicit full-map fits, and any manual zoom from `Todo` returns to
the panorama. `prefers-reduced-motion` is respected.

Mobile-first details: 44 px minimum touch targets, full-width stacked CTAs,
touch-specific hint copy, bottom-sheet detail panel, drag-to-pan and
pinch-to-zoom, two-row era legend, solid cover background, no horizontal
overflow from 320 px up to 1920 px. The prototype was verified with a local
browser QA suite covering desktop 1440×900 plus 13 viewports (320×568, 360×780,
375×667, 390×844, 412×915, 414×896, 768×1024, 820×1180, 1024×768, 1280×800,
1366×768, 1920×1080): layout, touch targets, labels, deep links, tour, ads
placeholders and runtime errors.

## Stack

- [Astro 7](https://astro.build) static output (`build.format: "directory"`),
  zero client framework; map interactions are plain TypeScript + SVG.
- `@astrojs/sitemap` for `/sitemap-index.xml`.
- Self-hosted fonts via Fontsource: Space Grotesk Variable (display), Instrument
  Sans Variable (body), IBM Plex Mono.
- Zod schema for the curated dataset at build time (invalid entries fail the build).
- Styling: hand-written CSS with custom properties; no runtime CSS framework.
- Hosting target: Cloudflare Pages (static assets in `dist/`).
- CI: GitHub Actions (`npm ci`, `npm run check`, `npm run build`).

## Local development

Requirements: Node `>= 22.23.4` (`.nvmrc` pins 24) and npm `>= 9.6.5`.

```bash
npm ci
npm run dev       # http://localhost:4321
npm run check     # astro check (types + templates)
npm run build     # static output in dist/ (65 pages)
npm run preview   # serve the build locally
```

## Project layout

```text
src/
  data/
    distros.ts        # curated dataset (type, dates, lineage, history, links)
    eras.ts           # five eras, colours, year -> era helper
    stories.ts        # seven guided-tour scenes (focus nodes + copy)
  lib/
    schema.ts         # Zod schema and shared literal unions
    tree.ts           # deterministic lane/year layout -> nodes, edges, lanes, eras
  pages/
    index.astro       # intro, topbar, SVG map, HUD, detail panel, story, search
    distro/[id].astro # static ficha per node
    fuentes.astro     # method, references, advertising/SEO notes
    privacidad.astro  # privacy notice
    404.astro
  scripts/tree.ts     # camera, zoom/pinch, panorama, semantic zoom, story, search
  styles/
    global.css        # tokens, map, HUD, detail, story, responsive breakpoints
    article.css       # ficha / sources / privacy pages
  components/
    Icon.astro        # inline icons
    AdSlot.astro      # placeholder or live AdSense unit
  layouts/BaseLayout.astro  # head, canonical, OG/Twitter, JSON-LD, optional AdSense
public/               # favicon, manifest, icons, robots.txt, _headers, og.png
.github/workflows/ci.yml
```

### Editing the data

`src/lib/tree.ts` derives x positions from `born` and family lane rows from
`family`; `src/data/distros.ts` is validated by `src/lib/schema.ts` at build
time. Each entry carries `id`, `name`, `label`, `born`, `family`, `kind`,
`status`, `major`, `tagline`, `summary`, `history`, `why`, `parents`
(`{ id, type }` — `based`, `origin`, `fork`, `legacy`), and optional links.
Layout constants (`YEAR_START`, `YEAR_END`, `PX_PER_YEAR`, `X0`, `ROW_H`,
`MAX_ROWS`) live at the top of `src/lib/tree.ts`; adding a node in a full lane
can move rows, so re-check label overlap after data edits.

The four edge types are explained on `/fuentes/`: `based` (derived from the
same base, often a repackaging), `origin` (direct ancestor), `fork`
(disagreement or independent continuation), `legacy` (project renamed or
succeeded). All 61 nodes are connected and reachable from the kernel.

## Environment variables

Copy `.env.example` to `.env` for local overrides. None of these are secrets,
but do not commit `.env`.

| Variable | Required | Purpose |
| --- | --- | --- |
| `SITE_URL` | no (defaults to `https://arboldelinux.pages.dev`) | Canonical origin used by Astro, sitemap and JSON-LD. Set it when deploying to a different domain. |
| `PUBLIC_ADSENSE_CLIENT` | no | AdSense publisher ID (`ca-pub-…`). When set, the AdSense script is added site-wide. |
| `PUBLIC_ADSENSE_SLOT` | no | Responsive ad unit slot. A real unit renders only when **both** AdSense values are present; otherwise `AdSlot.astro` shows an inert "espacio reservado" placeholder. |
| `GOOGLE_SITE_VERIFICATION` | no | Google Search Console HTML-tag token; adds `<meta name="google-site-verification">` at build time. |

The Cloudflare API token and account ID used for manual deploys live in the
operator environment (not in this repo).

## Advertising and consent

Ad slots are prepared but **inert by default**: without both AdSense variables
the site loads no Google scripts and shows labelled placeholders (the sticker
explains they are reserved, so users are not misled). Before turning ads on:

1. Get AdSense approval for `arboldelinux.pages.dev` (or the custom domain) and
   create a responsive display unit.
2. Set `PUBLIC_ADSENSE_CLIENT` and `PUBLIC_ADSENSE_SLOT` at build/deploy time
   (Cloudflare Pages env vars or `.env` locally) and rebuild.
3. Add a consent mechanism (CMP) for EEA/UK visitors if serving ads there, and
   update `/privacidad/` with the live configuration. Google's EU user consent
   policy expects a certified CMP; do not enable ads in those regions without it.
4. Keep the "Publicidad" label and never place units above the primary map
   controls or inside the guided-tour card.

The privacy notice already describes the future AdSense behaviour and links to
Google's ad settings, so reviewers can find it from the sitemap and article
footers.

## SEO and Google Search Console

Already in place: one canonical per page, Spanish `lang`, descriptive titles and
descriptions, Open Graph/Twitter image (`/og.png`, 1200×630), JSON-LD
(`WebSite`, `WebPage`/`CollectionPage`/`AboutPage`, `BreadcrumbList` on fichas),
`robots.txt` with sitemap URL, and `sitemap-index.xml` generated at build.

After the production deploy is approved:

1. Verify the property `https://arboldelinux.pages.dev` in Search Console using
   the HTML-tag method; put the token in `GOOGLE_SITE_VERIFICATION` and rebuild
   and redeploy so the meta tag is in the HTML. (DNS verification is an
   alternative if a custom domain is attached later.)
2. Submit `https://arboldelinux.pages.dev/sitemap-index.xml`.
3. Request indexing for `/` and `/fuentes/`; check Coverage for the 61 ficha
   URLs and `/privacidad/`.
4. Use URL Inspection before sharing; preview deployments (`*--*.pages.dev` and
   branch aliases) are for review only. Do not submit preview URLs.

Search Console access is tied to Sebastián's Google account; an agent cannot
verify or request indexing on his behalf without that session.

## Deploy (Cloudflare Pages)

The repo is wired for **manual** deploys from a clean `main`; there is no
push-to-main deploy workflow, so merging a PR changes `main` only. This keeps
production behind explicit approval (bank rule). CI runs on every PR and on
`main` (`npm ci`, `astro check`, `astro build`).

Requirements: `CLOUDFLARE_API_TOKEN` with Pages edit permission and
`CLOUDFLARE_ACCOUNT_ID` in the environment; Cloudflare Pages project named
`arboldelinux` (direct upload; the `linux-tree` Pages subdomain is already taken
globally, so the repo keeps the name and the site uses `arboldelinux.pages.dev`).

```bash
npm ci
npm run check
npm run build
npx --yes wrangler@4 pages deploy dist --project-name arboldelinux --branch main
```

- Production URL: `https://arboldelinux.pages.dev` (branch `main`).
- Preview of a branch/PR: deploy the same `dist/` with
  `--branch <branch>` (for example `prototype`) → `https://prototype.arboldelinux.pages.dev`.
  Preview deployments are for review; do not submit them to Search Console.
- Verify a deploy by probing the deployed HTML, `/sitemap-index.xml`, `/og.png`,
  `/robots.txt` and one `/distro/<id>/` page, and confirming the deployed asset
  hash matches the local build.
- `.env` files are never deployed; `dist/` contains only public build output.
  Do not add internal notes, QA screenshots or audit dumps to `dist/`.

## Verification log (prototype, 2026-12-18)

- `npm run check` — passes with no errors.
- `npm run build` — `65 page(s) built`, static + sitemap generated.
- Local browser QA (Playwright/Chromium, not committed): **355/355 checks
  passed, 0 runtime errors** across desktop flow and 13 viewports, including
  intro fit/CTA visibility, journey legend fit, 44 px touch targets, accessible
  names, home panorama density/collisions, detail sheet, story scenes, search,
  deep links, manual zoom-out stopping at the panorama, `Todo` full fit, empty
  search state, article pages, 404, placeholder ads, and clean console. The
  `/privacidad/` page passed a separate desktop/mobile overflow and visibility
  check after it was added (65 pages in total).
- Visual review with screenshots; mobile cover uses an abstract branch diagram
  and solid background, two-row era legend and full-width CTAs.

## 3D star sky (`/estrellas/` and `/en/stars/`)

A second, explorable view reads `/data/registry.json` at runtime and paints one
glowing star per node with **its distro logo at the centre**, coloured halos by
era, thin curved lineage filaments and a starfield backdrop. It is staged by
lineage depth around the focused node: the kernel (or whatever node you jump
to) is the large front star with its HUD card, its direct parent or parents sit
behind and above it as dimmer, clickable stars with a distinct label border
(so the diagram keeps the upstream lineage in view), direct children sit behind
it smaller and dimmer (up to 10 on desktop / 4 on phone, majors first), then
grandchildren and generations 3–4 shrink almost to ghosts. Everything else
stays reachable from the **lineage tree sidebar** (`ÁRBOL` / `Tree`), which
lists all 61 nodes, highlights the current location, expands ancestors on
focus and jumps to any sibling or deep node; `Volver al kernel` resets. It opens
by default on desktop and as a drawer on phones. Drag/one-finger to orbit,
wheel/pinch to zoom, tap/click a star to focus it, Esc/close to dismiss the
card. Built with Three.js, loaded only on those routes, respects
`prefers-reduced-motion` and falls back to a message with a 2D link when WebGL
or the registry is unavailable. The 2D map keeps its `✦ Cielo 3D` shortcut in
the HUD. The 3D page is bilingual ES/EN with `hreflang` alternates.

Logos live in `public/logos/<id>.png` (61 normalized 128×128 PNGs, one per node,
sourced from official sites, Wikimedia/Wikipedia marks or official project
avatars; provenance and source URLs are in `public/logos/manifest.json`;
trademarks belong to their projects). The star renderer still falls back to a
two-letter monogram if a future node has no logo file.

## Registry and scalability

`src/data/registry.json` is the bilingual reference registry (`version 1.0.0`,
61 nodes, Spanish + English prose for all records). It is downloadable at
`/data/registry.json` (static endpoint built from the same source) and is the
only input of the 3D sky: **adding a node + its logo makes it render with no
code changes** (position, era colour, constellation edges, label and card are
derived). See [`docs/registry.md`](docs/registry.md) for the node shape, the
checklist and the invariants to respect when the future discovery engine writes
to it (stable IDs, parent integrity, required provenance links, localized
fields, no hard-coded counts). The 2D site still reads its original TypeScript
dataset; migrating it to the same registry is the next i18n/registry step.

## Internationalization status

- **Done:** bilingual registry (ES/EN for all 61 tagline/summary/history/why
  fields), bilingual 3D star sky routes with `hreflang` alternates and language
  switch.
- **Pending (next PR):** static English routes for the 2D map, fichas,
  sources/privacy and 404 (`/en/`, `/en/distro/<id>/`, `/en/sources/`,
  `/en/privacy/`), plus the 2D UI/story strings. The translated prose is already
  in the registry, so this is routing/component work rather than new copy.

## Known limitations / next steps

- **Data is curated, not exhaustive.** ~60 projects out of thousands; some
  dates (e.g. first public release vs. founding year) are debated. Every ficha
  links to its official site and Wikipedia; corrections should go through an
  issue/PR with a source.
- **Hand-curated lineage** is defensible but not academic historiography; the
  edge types and selection criteria are documented on `/fuentes/`.
- **Ads are placeholders.** No AdSense account, no CMP, no ads.txt until the
  operator enables them; this is intentional for the prototype.
- **Search Console is not set up yet.** It requires the production deploy plus
  the owner's Google verification token.
- **No automated tests are committed** in v0.1 (the QA harness was local);
  adding a Playwright suite under `tests/` and a CI job is a candidate next step.
- **No custom domain, no analytics** (by design), no comments/newsletter.

## License and content

Source code is provided for the Árbol de Linux project. Distribution names and
logos belong to their respective projects; this site links to official sites and
does not ship third-party logo assets. Wikipedia text was used for research and
is paraphrased in Spanish.
