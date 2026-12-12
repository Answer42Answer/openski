# 万峰通化滑雪度假区 · Wanfeng Tonghua

This simulation models the 2026–27 season. It does not report live openings
or provide navigation guidance.

## Terrain, trails and tree cover

- Pistes, lift routes, buildings and roads © [OpenStreetMap contributors](https://www.openstreetmap.org/copyright).
  The OSM-derived data in `resort_data.json` and `city_data.json` is available under
  [ODbL 1.0](https://opendatacommons.org/licenses/odbl/1-0/).
  The [OSM extract](https://api.openstreetmap.org/api/0.6/map.json?bbox=125.92,41.619,125.978,41.669)
  was retrieved December 12, 2026.
- Elevation comes from [Mapzen Terrain Tiles on AWS](https://registry.opendata.aws/terrain-tiles/)
  ([providers and attribution](https://github.com/tilezen/joerd/blob/master/docs/attribution.md)).
  The local 4.8 km square and 56 km panorama use Z14 and Z11 Terrarium tiles.
  The grid is interpolated. Piste centerline heights are smoothed to remove
  short uphill steps. The check measures the difference against the local DEM.
  The rendered mesh uses a local correction of at most 2.5 m per vertex
  where resampling would reintroduce uphill steps on groomed runs.
  As in the shared calibration script, the reported maximum slope uses the
  95th percentile of sampled slopes on runs with at least five points.
- © ESA WorldCover project 2021 / Contains modified Copernicus Sentinel data (2021) processed by ESA WorldCover consortium.
  [Zanaga et al., ESA WorldCover 10 m 2021 v200](https://doi.org/10.5281/zenodo.7254221)
  is available under [CC BY 4.0](https://creativecommons.org/licenses/by/4.0/).
  The blue channel in `terrain_splat.png` samples tree cover (class 10) from
  tile N39E123, cropped, reprojected and cleared around mapped pistes and roads.
  Individual trees, canopy shading and changes since 2021 are approximations.

## Satellite comparison and piste widths

Contains modified Copernicus Sentinel data (2025, 2026).
[Sentinel-2 L2A COGs](https://registry.opendata.aws/sentinel-2-l2a-cogs/)
from tile 52TBM provide the 10 m green band (B03).
The comparison reprojects the UTM grid (EPSG:32652) to the same local
east/south axes as the terrain. Each north-up image covers 3.2 km square
and stretches brightness between its own 2nd and 97th percentiles.
The February 13 and November 25, 2026 images illustrate different snow
conditions. Shadows and snowmaking affect brightness. The November scene
is used only for display.

Width estimates use January 24 and February 13, 2025 and January 4,
February 3 and February 13, 2026. At each cross-section the script looks
for half-contrast snow edges on both sides of the mapped centerline.
It rejects junctions, low contrast and unstable or off-center estimates.
Each accepted section needs at least three usable dates. A run needs at
least 12 sections covering at least 40% of the sampled positions.
Samples along a run can share pixels.

The model narrows the default 36 m corridor only when the overall median
is at most 30 m and at least four daily medians are below 32 m.
D3, D6 and E1 use 25 m. C4, D4, D7 and E4 use 30 m. The remaining runs
retain 36 m, including those with insufficient samples. These coarse
width classes approximate the visible snow strip. Surveyed boundaries
and the daily groomed area may differ. Width estimation leaves the
mapped centerlines and lift positions unchanged.

The [mapped practice run](https://www.openstreetmap.org/way/1567009029)
covers only the lower part of the snowfield. Six estimated points extend
it uphill along the snow strip visible north of B in the five winter
scenes. These points are for the simulation and have no survey accuracy.
Each conveyor unloads at a nearby downhill sample on this run.

## Reading the season map

The resort's *2026–2027 雪季雪道图*, page 1, supplies the grades, signed names
and activity zones. The map illustration is excluded from the distributed
assets. The correspondence below follows the branches and junctions in OSM.
The map is schematic, so the model follows OSM geometry except for
the practice extension described above.

| Existing code | Season label or feature | Modeled change |
| --- | --- | --- |
| C1, C3 | 冠军道, 逐梦道 | Named runs from the C summit |
| D1, E5 | 万峰大道, 天梯大道 | Named runs, E5 joins D3 to E3 |
| D3, D5 | 中级, 高级 | Blue and navy on the season map |
| L4, L5 | 连接道, 山顶连接道 | Short downhill links, L5 modeled from E toward D |
| D6, D7, L3 | 野雪道, 专业追逐道, 田埂 | D6 ungroomed, other two identified by label |
| E1, E6 | 地形公园 | Park sections |
| E2, D9 | 波浪道, 小U池 | Roller section and small halfpipe |

The 29 entries include two short links and the mapped practice area. The
published [L5 geometry](https://www.openstreetmap.org/way/1206831857)
stops short of D summit. The engine keeps it selectable without diverting the
default [E gondola](https://www.openstreetmap.org/way/1206831858) to
[E3](https://www.openstreetmap.org/way/1206831850) loop.
A1 and A2 retain the earlier codes where the map obscures their labels.
Cross-country routes, jumps, tubing and the exact A-area park layout remain
outside the playable downhill coverage. Feature limits and obstacle sizes
are simulation estimates.

The [66ski video index](https://66ski.com/2/wftrail.html) and the
[E2/E3 recording description](https://www.bilibili.com/video/BV1Pb4y1471k/)
provide historical route context only. No coordinates or measurements were
inferred from video frames.

## Lift calibration

[Doppelmayr Yearbook 2022, pp. 64–65](https://www.doppelmayr.com/wp-content/uploads/2023/07/Yearbook_2022_DEU_web.pdf#page=64)
and [pp. 96–97](https://www.doppelmayr.com/wp-content/uploads/2023/07/Yearbook_2022_DEU_web.pdf#page=96)
supply the rated data and reference photos of the red gondolas and open chairs.

| OSM way | Type | Inclined length | Rated rise | DEM rise | Speed | People/h | Mapped intermediate towers |
| --- | --- | ---: | ---: | ---: | ---: | ---: | ---: |
| [A](https://www.openstreetmap.org/way/1206831875) | 8-MGD | 1053 m | 151 m | 152 m | 6 m/s | 2200 | 6 |
| [C](https://www.openstreetmap.org/way/1206831881) | 4-CLD | 1174 m | 280 m | 280 m | 5 m/s | 2000 | stations only |
| [D](https://www.openstreetmap.org/way/1206831874) | 4-CLD | 1466 m | 442 m | 435 m | 5 m/s | 2200 | 8 |
| [E](https://www.openstreetmap.org/way/1206831858) | 8-MGD | 1747 m | 408 m | 402 m | 6 m/s | 2200 | 10 |

Station ground heights remain on the DEM. Carrier spacing uses rated capacity
and line speed. Tower heights, C tower locations, station deceleration and
sag are simulated. The models approximate the photographed equipment.
[B](https://www.openstreetmap.org/way/1206831880) uses a surface conveyor
based on the season map symbol. OSM records a drag lift, so B's exact
equipment and speed remain uncertain. Four additional mapped carpets are
M1, M2, M4 and M5. Visitor counts and fallback weather are estimates.

The overview labels both endpoints of A through E. The four closely
spaced M conveyors share a label in the overview. Hovering a lift row
shows its two individual stations and highlights their connection.
Each endpoint uses the matching pylon position and lift elevation.

## Rebuild and verify

With NumPy and Pillow installed, run these commands from the repository root.

```sh
PYTHONHASHSEED=0 python3 scripts/build_jilin_wanfeng.py
python3 scripts/build_jilin_wanfeng.py --check
```

The first run needs internet access for missing OSM, DEM and WorldCover
inputs. The check runs offline on the shipped assets. Open
`/?resort=jl_wanfeng` locally. Use `&autostart=1&trail=D9&cruise=1`
to test a signed trail by its original code. Use `&satellite=1&trail=D3`
to compare the selected centerline against the two dated images.

The normal build reuses `scripts/wanfeng_sentinel.json` and both PNGs.
To refresh them, install SciPy, pyproj and rasterio in addition to NumPy
and Pillow. Run `python3 scripts/calibrate_wanfeng_satellite.py` using
the current resort centerlines, then repeat the build and check above.
The optional step caches cropped inputs in `raw_data/wanfeng_sat/`.
