# Registry — reference data for the Linux Tree

The bilingual registry is the single source of truth for the 3D star sky and the
future discovery engine. It is a plain JSON document you can download, edit and
validate; the renderer reads it at runtime and paints whatever valid nodes it
contains.

- Source file: `src/data/registry.json` (version `1.0.0`)
- Public, downloadable URL: `/data/registry.json` (generated from the source at build time)
- Logo files: `public/logos/<id>.png` (128×128 PNG, transparent when possible)
- Logo provenance/fallbacks: `public/logos/manifest.json`

## Node shape

```json
{
  "id": "debian",
  "name": "Debian",
  "label": "Debian",
  "born": 1993,
  "family": "debian",
  "kind": "distro",
  "status": "active",
  "major": true,
  "logo": "/logos/debian.png",
  "tagline": { "es": "…", "en": "…" },
  "summary": { "es": "…", "en": "…" },
  "history": { "es": "…", "en": "…" },
  "why": { "es": "…", "en": "…" },
  "parents": [{ "id": "linux", "type": "kernel" }],
  "official": "https://www.debian.org/",
  "wikipedia": "https://en.wikipedia.org/wiki/Debian",
  "tags": ["debian", "apt", "dpkg", "1993", "software libre"]
}
```

- `label` is optional; the renderer uses it as the short star label, falling back to `name`.
- `tagline`, `summary`, `history`, `why` are localized objects; `es` and `en` are both required by convention.
- `parents` drive the parent/child connectors in the 3D sky and the lineage/derivatives sections of every localized page (`kernel`, `derive`, `fork`, `rebuild`, `continuation`, `based`, `origin`, `legacy`).
- `logo` is a public path; if the image is missing, the star falls back to a two-letter monogram.
- `official` / `wikipedia` are the documentation/provenance links. They are optional for newly discovered nodes.

## Adding a distro (manual or discovery engine)

1. Append one node to `nodes` with a new stable `id` (lowercase kebab-case), its `born`, `family`, `kind`, `status`, `parents`, links and both language blocks.
2. Save a logo at `public/logos/<id>.png` (square PNG) and add an entry to `public/logos/manifest.json` if you downloaded it from a source.
3. Rebuild (`npm run build`) or, for the live 3D sky, publish the updated `/data/registry.json` and logo. No renderer code needs to change: the star position, colour, era, constellation edges, label and card are derived from the entry.

For a future **discovery engine**, write to the same node shape and keep the
following invariants:

- **Stable, unique IDs** (dedupe key); never reuse an ID for a different project.
- **Provenance is data, not code:** keep `official`/`wikipedia` at minimum; extra source fields can be added later without touching the renderer (unknown fields are ignored).
- **Relationship integrity:** every `parents[].id` must already exist in `nodes`; cycles and self-parents are invalid.
- **No hard-coded counts in the view:** the 3D sky iterates `nodes` and `edges`; hero/HUD copy deliberately avoids a fixed count so the registry can grow.
- **Performance envelope:** the current Three.js scene uses one sprite pair per node plus one line per edge and a 1,500-point background. It stays comfortable in the low hundreds of nodes; beyond that, batch stars into instanced points and cluster labels at far zoom (the label layout already hides collisions and non-major labels). The `/data/registry.json` download stays cacheable and can be split/paginated later without changing the node schema.
- **Localized fields required:** discovery output must provide `es` and `en` for the four prose fields (or leave them empty until reviewed; missing translations fall back to Spanish in the UI).

## Validation checklist

- `nodes.length === 61` in v1.0.0 (the renderer does not depend on this number).
- Every `id` unique, every `parents[].id` exists, `family` in `root|debian|redhat|suse|slackware|arch|gentoo|independent|embedded`.
- Every node has four non-empty `es` fields, four non-empty `en` fields, `logo` path and `born` in 1991–2026.
- Every `public/logos/<id>.png` opens as a valid PNG.
