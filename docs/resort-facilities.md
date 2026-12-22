# Resort Facilities Schema (`facilities.json`)

Each resort under `public/data/resorts/<resort_id>/` may include an optional `facilities.json` file that configures night-skiing illumination, snowmaking coverage, start-arch placement, and explicit B-net overrides from verifiable real-world sources.

---

## Core Principles

1. **Real Sources Only**: Never invent a URL, publication date, or survey claim. Every non-inferred file must list verifiable references in `sources`.
2. **Explicit Provenance**: Every top-level file and sub-block carries `provenance: "surveyed" | "sourced" | "inferred"`.
   - `"surveyed"`: Directly measured in field survey / official engineering plan / georeferenced imagery.
   - `"sourced"`: Published in official resort trail maps, lift/night-skiing schedules, or reputable news reports, mapped to existing OSM trail ways.
   - `"inferred"`: Estimated or matched heuristically (for example, exact OSM way correspondence of a newly named route, exact snow-gun spacing, or resorts without a `facilities.json` file).
3. **Default When Absent**: If `public/data/resorts/<resort_id>/facilities.json` is not present:
   - Night floodlights default to **none** (`0` masts), marked `"inferred"`.
   - B-nets, edge poles, trail discs, tower crash pads, queue lanes, merge slow banners, and base/summit map boards are placed deterministically by `src/engine/FacilityRules.ts` from `PisteEdges`, DEM slopes, lift towers, buildings, and trail junctions.

---

## JSON Schema (`version: 1`)

```json
{
  "version": 1,
  "resortId": "jl_songhuahu",
  "provenance": "sourced",
  "sources": [
    {
      "title": "Publication or Official Resort Map Title",
      "url": "https://example.com/official-map",
      "date": "2026-12-17",
      "note": "Brief summary of what this source establishes."
    }
  ],
  "nightSkiing": {
    "enabled": true,
    "provenance": "sourced",
    "hoursNote": "18:00–21:00",
    "litMagicCarpets": true,
    "mastSpacingM": 58,
    "litTrails": [
      "896035834",
      {
        "trail": "tr_213556385",
        "range": [0.32, 1.0],
        "provenance": "inferred",
        "note": "Only mid/lower section is floodlit."
      }
    ],
    "note": "Optional human-readable scope note."
  },
  "snowmaking": {
    "provenance": "inferred",
    "mode": "groomed",
    "runs": ["896035836"],
    "spacingM": 135,
    "side": 1,
    "maxElevationM": 1200,
    "note": "Snow guns and paired hydrants placed along one consistent side."
  },
  "startArch": {
    "provenance": "inferred",
    "enabled": true,
    "trail": "896035836"
  },
  "netOverrides": {
    "provenance": "sourced",
    "suppressTrails": [],
    "forceSegments": [
      {
        "trail": "896035836",
        "side": -1,
        "startFrac": 0.12,
        "endFrac": 0.18,
        "reason": "dropoff",
        "severe": false
      }
    ]
  }
}
```

### Field Reference

| Field | Type | Required | Description |
| :--- | :--- | :--- | :--- |
| `version` | `1` | Yes | Schema version (`1`). |
| `resortId` | `string` | Yes | Must match the directory name under `public/data/resorts/<id>/`. |
| `provenance` | `"surveyed" \| "sourced" \| "inferred"` | Yes | Overall provenance tier of the file. |
| `sources` | `FacilitySourceRef[]` | Yes | Array of `{ title, url, date?, note? }`. Required to be non-empty whenever `provenance !== "inferred"`. |
| `nightSkiing.enabled` | `boolean` | Yes | Whether night floodlight masts are installed at this resort. |
| `nightSkiing.provenance` | `FacilityProvenance` | Yes | Provenance of the night-skiing configuration. |
| `nightSkiing.litTrails` | `(string \| NightTrailConfig)[]` | Yes | Trails with floodlight masts, matched by `id`, `name`, `en`, or OSM way ID. Object entries may restrict `range: [startFrac, endFrac]` in `0..1` and tag per-trail `provenance`. |
| `nightSkiing.litMagicCarpets` | `boolean` | No | When `true`, illuminates magic-carpet beginner belts. |
| `nightSkiing.mastSpacingM` | `number` | No | Target spacing between 14 m floodlight masts along lit runs (`38..95`, default `58`). |
| `snowmaking.mode` | `"groomed" \| "listed" \| "none"` | No | `"groomed"` equips primary groomed downhill runs; `"listed"` equips only `snowmaking.runs`; `"none"` omits snow guns. |
| `snowmaking.side` | `-1 \| 1` | No | Consistent service flank (`-1` skier's left, `1` skier's right; default `1`). |
| `snowmaking.spacingM` | `number` | No | Spacing between snow gun + hydrant stations (`75..240`, default `135`). |
| `snowmaking.maxElevationM` | `number` | No | Optional elevation cap (e.g. base-only snowmaking at high-snowfall resorts). |
| `startArch.enabled` | `boolean` | No | At most **one** start arch is ever placed per resort (`true` default). Set `false` to omit. |
| `startArch.trail` | `string` | No | Optional trail `id` / `name` / `en` for the single resort start arch. |
| `netOverrides` | `object` | No | Optional `suppressTrails` list or `forceSegments` array with explicit `NetReason` (`"dropoff" \| "outside-bend" \| "tower" \| "building" \| "merge" \| "queue"`). |

---

## Validation

Run the facility validator across all resorts after adding or editing any `facilities.json` or trail/lift data:

```bash
node scripts/validate_facilities.mjs
```

The validator checks schema integrity, prints B-net length per km of groomed run, net share of total run edge length, breakdown by hazard reason, floodlight mast count, and fails if any net, pole, snow gun, hydrant, sign, arch pillar, or mast stands inside any run (`PisteEdges.clearance < 0`).
