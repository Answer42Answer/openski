# Resort Facilities & Regional Safety Netting (`fencing_profiles.json` & `facilities.json`)

OpenSki separates **regional safety-netting profiles** (`src/engine/fencing_profiles.json`) from optional **per-resort overrides and night-skiing schedules** (`public/data/resorts/<resort_id>/facilities.json`). No regional fencing percentages are hardcoded in TypeScript logic.

---

## Core Principles & Provenance

1. **Real Sources Only**: Never invent a URL, date, procurement quantity, or field survey claim.
2. **Honest Provenance Tiers**: Every file and sub-block carries `provenance: "surveyed" | "sourced" | "rider-reported" | "inferred"`:
   - `"surveyed"`: Directly measured by field survey / engineering plan / georeferenced imagery. **Never used for regional or per-resort fencing coverage percentages.**
   - `"sourced"`: Published in official resort trail maps, night-skiing schedules, national/local standards, or verifiable procurement notices.
   - `"rider-reported"`: First-hand operational report from riders who have skied the resorts (e.g., Xinjiang resorts fencing essentially all groomed runs on both sides).
   - `"inferred"`: Estimated coverage range, heuristic OSM way matching, or default fallback when no resort-specific file exists.
3. **Strict Quantity Hygiene**:
   - **Jiangjunshan procurement (2026-07-15)** (`http://www.china-zbycg.com/guest/info/4/753/440.html`) records **one procurement batch only, not total resort stock**: 8,000 m B-net, 6,500 poles, 900 m A-net (205 posts, 4,050 m² net), 300 lamp pads, 500 hydrant pads, 200 column pads.
   - **Koktokay procurement (2025-06-24)** (`https://www.longdaoyun.com/business/details/5030203562489503286.html`) records hardware specs: 2 m × 20 m red/blue nets, 8 cm mesh, 5 mm twine, 10 mm border rope, and 3,000 polycarbonate poles (3.0 m × 35 mm, red/blue). The raw net quantity in that notice has an ambiguous unit and is **never** cited as metres.

---

## Regional Fencing Profiles (`src/engine/fencing_profiles.json`)

| Profile ID | Scope | Target Share of Exterior Groomed Run Edges | Provenance | Operational Basis |
| :--- | :--- | :---: | :---: | :--- |
| `xinjiang` | Xinjiang alpine resorts (Jiangjunshan, Koktokay, Jikepulin, Silk Road, etc.) | **80–92%** | `rider-reported` | First-hand rider report: essentially all groomed runs fenced on both sides; openings only at junctions, lift access, park features, and marked off-piste gates. |
| `mainland_other` | Other Mainland China resorts (Chongli, Beijing, Heilongjiang, Jilin other than Songhua Lake, etc.) | **60–80%** | `inferred` | Beijing DB11/T 875-2017 (both sides of intermediate & advanced runs) + GB/T 43701-2024 (bends, stop zones, merges, pylons, carpets). |
| `songhuahu` | Songhua Lake (`jl_songhuahu`) | **50–65%** | `inferred` | 2016 guest/media report (`a-site.cn/article/489995.html`): all runs originally carried orange netting, with selected forest edges opened after 2016 for glade skiing. |
| `japan` | Japan resorts (`jp_*`) | **10–20%** | `inferred` | Hazard-focused boundary fencing at drop-offs, steep sides, lift towers, buildings, sharp outside bends, and lift queues, leaving tree-skiing flanks open. |

---

## Safety Netting & Pad Engineering (`GB/T 43701-2024`)

Reference standard: GB/T 43701-2024 (`https://www.bzxz.net/bzxz/187272.html`).

- **Fence Line Placement (`NetPlanner.ts`)**:
  - Follows `PisteEdges` organically `0.55–1.95 m` outside the groomed edge (never a fixed constant offset), gently wavy, closing in on narrow traverses (`< 20 m` width or steep cross-slope), and flaring smoothly outward toward entries and openings.
  - Openings occur **only** at trail junctions/merges/shared bowls, lift access portals, park features, building clearance envelopes, and marked off-piste gates. No net ever crosses a skiable line (`edges.clearance >= 0` everywhere).
- **B-Net**:
  - ~20 m sections, pole spacing **1.5–2.2 m** (nominal 1.9 m), net height **>= 2.0 m** above snow (`2.08 m` at poles, `>= 2.00 m` at sag), bottom gap **2–5 cm** (`3.5 cm`) with wind-packed snow berm at the foot, red/blue or orange/blue sections matching resort palettes.
  - Consecutive sections overlap **>= 1.5 m** (`1.65 m`) with the **uphill section strictly on the run side** and the downhill section tucked `+12 cm` on the hazard side through the overlap so sliding skiers never catch a leading edge.
- **A-Net**:
  - Placed on drop-offs and steep rocky/treed embankments on intermediate, advanced, and expert runs, with **B-net 1.5 m in front** (on the run side).
  - Height **>= 2.5 m** (`3.2 m` above snow), heavy steel posts every **2–3 m** (`2.5 m`) with outward rake and lower safety-orange crash pad sleeves.
- **C-Net**:
  - Placed at lift boarding queue corrals, along both flanks of magic carpets (outside runs), and at beginner merges / closure tapers (`1.15 m` tall crowd mesh, ~2 m poles).
- **Orange Crash Pads**:
  - Fitted on **lamp posts** (`PaddedMast.ts`), **snowmaking hydrants** (`PisteFurniture.ts`), **lift pylons** near runs, and **snow gun towers**.
- **Net-Mounted Signage**:
  - Trail-name/number discs (~every 190 m) and `SLOW` banners (at merges and runout stop zones) mount directly onto B-net poles/bays where fenced, falling back to freestanding edge poles/twin poles only on unfenced stretches.
- **Rendering & Collision (`NetRenderer.ts`)**:
  - Analytical `fwidth` box-filtered diamond mesh shader (8 cm B-net, 11 cm A-net, 6.5 cm C-net) produces crisp near mesh and smooth moire-free distance fade before `StaticVisibility` culling, patched with `patchMaterialWithTerrainLight`.
  - Soft collision segments match the drawn net within 5 cm via `CollisionWorld.addFenceSegment` and stay soft (no hard wipeout on grazing fence contact).
  - Total `buildPisteFurniture` draw-call budget: **<= 14 draw calls**.

---

## Per-Resort `facilities.json` Schema (`version: 1`)

```json
{
  "version": 1,
  "resortId": "jiangjunshan",
  "provenance": "sourced",
  "sources": [
    {
      "title": "Verifiable Publication or Procurement Notice Title",
      "url": "https://example.com/source",
      "date": "2026-07-15",
      "note": "Brief factual summary."
    }
  ],
  "fencing": {
    "profile": "xinjiang",
    "provenance": "rider-reported",
    "targetRangePct": [80, 92],
    "colorPalette": {
      "primary": "red",
      "secondary": "blue",
      "pattern": "red-blue-blocks",
      "blockSections": 4
    },
    "specs": {
      "bNetSectionM": 20,
      "bNetPoleSpacingM": 1.9,
      "bNetHeightM": 2.08,
      "bNetBottomGapM": 0.035,
      "bNetOverlapM": 1.65,
      "bNetMeshCm": 8,
      "bNetPoleLengthM": 3.0,
      "bNetPoleDiameterMm": 35,
      "aNetHeightM": 3.2,
      "aNetPostSpacingM": 2.5,
      "aNetBehindBNetM": 1.5
    },
    "pads": { "lamp": true, "hydrant": true, "pylon": true, "gun": true },
    "runOverrides": [
      {
        "trail": "1020463120",
        "mode": "both",
        "color": "red",
        "offPisteGates": [0.48],
        "provenance": "rider-reported",
        "note": "Per-run override note."
      }
    ]
  },
  "nightSkiing": {
    "enabled": true,
    "provenance": "sourced",
    "hoursNote": "20:00–23:00",
    "litMagicCarpets": true,
    "mastSpacingM": 58,
    "litTrails": ["1020463120"]
  },
  "snowmaking": {
    "provenance": "inferred",
    "mode": "groomed",
    "spacingM": 130,
    "side": 1
  },
  "startArch": {
    "provenance": "inferred",
    "enabled": true,
    "trail": "1020463120"
  }
}
```

### Key Field Rules

- `fencing.provenance` (and any `runOverrides[].provenance`) MUST be `"rider-reported"` or `"inferred"` — **never `"surveyed"`**.
- `nightSkiing.enabled` defaults to `false` (`0` floodlight masts, `provenance: "inferred"`) whenever a resort lacks a sourced night-skiing schedule.
- `runOverrides[].mode` supports `"both" | "left" | "right" | "hazard-only" | "none"`.

---

## Validation

Run the facility validator across all resorts (or pass a resort ID / prefix filter):

```bash
node scripts/validate_facilities.mjs
node scripts/validate_facilities.mjs jiangjunshan
```

The validator:
1. Validates `src/engine/fencing_profiles.json` and all per-resort `facilities.json` schemas (including provenance rules).
2. Reports per-resort **regional profile**, **provenance**, **target range**, **fenced share of exterior groomed run edges**, **left-side %**, **right-side %**, **raw edge %**, **A-net / B-net / C-net metres**, **net-mounted discs/SLOW count**, **orange pad counts**, **floodlight mast count**, and **run-crossing / inside-run count**.
3. **Fails** if:
   - Any resort misses its regional fencing profile `[targetMinPct, targetMaxPct]` by **more than 5 percentage points**,
   - Any net vertex, pole, midpoint, or segment stands inside or **crosses any run**,
   - Any B-net violates GB/T 43701-2024 overlap (`>= 1.5 m` with uphill section on the run side), height (`>= 2.0 m`), bottom gap (`2–5 cm`), pole spacing (`1.5–2.2 m`), or offset variation (`0.5–2.0 m`, non-fixed),
   - Any A-net violates height (`>= 2.5 m`), post spacing (`2–3 m`), or `1.5 m` setback behind B-net.
