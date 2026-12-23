## OpenSki architectural kit

The current base_lodge, summit_lodge, resort_chalet and lift_terminal models are original procedural assets for OpenSki, distributed under the repository MIT license. Regenerate them from the project root with Blender 5.3.

```sh
blender -b --factory-startup --python-exit-code 1 -P scripts/build_alpine_architecture.py
```

The meshes contain metre-based UVs and vertex colours. Wood, masonry, normal maps and window interiors are generated locally by src/engine/Architecture.ts. The buildings are artistic approximations. Their glazing uses the shared lighting reference credited below.

## Valley streets

The additional centre lines in `public/data/resorts/jiangjunshan/valley_streets.json` are derived from [OpenStreetMap contributors](https://www.openstreetmap.org/copyright) under the Open Database License 1.0. Rebuild with `node scripts/build_valley_streets.mjs` from the local OSM audit. Heights are sampled from the existing terrain at load time. The snow coverage and lighting are illustrative.

## Lift equipment

The current `gondola_pro.glb` and `lift_pylon.glb` are original OpenSki meshes. Run `blender -b --factory-startup --python-exit-code 1 -P scripts/build_transport.py` in the project root. The cabin origin follows the rope. The tower scales to the spacing of the cable lanes and the surveyed lift supports. The appearance is illustrative.

The three irregular buildings above Altay use approximate wing outlines derived from [OpenStreetMap contributors](https://www.openstreetmap.org/copyright), ODbL, ways 1349926610–1349926612 in the local city export. Their storey counts and façades are artistic estimates. Source terrain and map files are unchanged.

## Original rider kit and crowd

Regenerate the original OpenSki attachments and crowd in Blender 5.3. Both player models retain their skeletal animation and clothing presets. The goggle coating approximates thin-film interference at three visible wavelengths using the optical path difference in [Khronos KHR_materials_iridescence](https://github.com/KhronosGroup/glTF/tree/main/extensions/2.0/Khronos/KHR_materials_iridescence). The refractive index and film thickness are illustrative. The visor samples the local height and lighting fields, plus nearby silhouettes in the desktop close-up. The kit uses metres in glTF rest space. Bindings, the two grips and the touring pack use local attachment space. The crowd uses five relative pose targets and two additive arm motions per mesh and retains fixed boots on the board.

```sh
blender -b --factory-startup --python-exit-code 1 -P scripts/build_rider_kit.py
node scripts/build_rider_lod.mjs
blender -b --factory-startup --python-exit-code 1 -P scripts/build_crowd.py
node scripts/build_guest_lod.mjs
```

## Outerwear

[Fabric 0032](https://www.texturecan.com/details/209/) by TextureCan is available under [CC0](https://www.texturecan.com/terms/). Run `node scripts/pack_fabric.mjs /path/to/fabric_0032_1k_m7U2WD.zip` with unzip and FFmpeg installed to rebuild `shell_folds.jpg`. The packed channels contain the tangent-space normal X and Y components and ambient occlusion. The jacket mesh, seams and deformation are generated separately in `Parka.ts`.

## Mountain silhouettes

`node scripts/build_ridge_mesh.mjs` rebuilds the per-resort `ridge_mesh.bin` files from [Terrarium elevation tiles](https://registry.opendata.aws/terrain-tiles/) in `raw_data/dem_tiles_z11`. The optional first argument selects a resort. The second is an additional tile directory. For Shennongjia, save the 20 tiles with X from 1650 to 1653 and Y from 832 to 836 from `https://s3.amazonaws.com/elevation-tiles-prod/terrarium/11/{x}/{y}.png` as `11_{x}_{y}.png` and run `node scripts/build_ridge_mesh.mjs shennongjia /path/to/tiles`. Node and FFmpeg are required only when rebuilding.

The 1025 × 1025 grid is a resampling of the available source. Adaptive triangulation spends vertices where elevation varies, with heights quantized at 0.125 m. These spacings describe the representation, not the accuracy of the survey. The original outer vista still provides the fallback mesh and lighting data.

## Snow cover

Contains modified Copernicus Sentinel data 2025. [Sentinel-2 L2A data](https://registry.opendata.aws/sentinel-2-l2a-cogs/) were accessed via Earth Search under the [Copernicus Sentinel data licence](https://ewds.climate.copernicus.eu/licences/ec-sentinel). Each source scene is identified in `scripts/build_winter_cover.py`. The game uses a derived scalar estimate to blend winter ground materials. Terrain shadows, vegetation and cloud introduce uncertainty. Each field is a winter snapshot and cannot predict current snow conditions.

To rebuild, install NumPy, SciPy, rasterio and pyproj in a Python environment, then run `python scripts/build_winter_cover.py /path/to/empty-cache`. An optional list of resort names limits the downloads. The script reads just the relevant windows in the public COGs. Band references and local coordinates are recorded in the script and each site's terrain metadata. Ten resorts store 1360 × 1360 samples at a nominal 10 m spacing. Jiangjunshan uses a 2048 × 2048 field derived from S2B_45UWP_20250206_0_L2A and the southern strip of S2B_45TWN_20250127_0_L2A. A 2.12 km transition blends their reflectances. Spacing increases from 10 m inside the central 10.24 km square to 35 m at the edge of the 33.28 km square. The shader fades to procedural materials near the edges. The shortwave infrared and classification bands are originally 20 m. The underlying data stay in the cache. The land-cover layer ships as gzip-compressed 8-bit material weights. The slope layer below incorporates an estimate from the same observations.

## Mountain cafe

The summit cafe is an original interior for this simulation. `scripts/build_coffee_shop.py` constructs the cedar shelving, bar, espresso equipment, seating and luminaires in Blender. Run `blender -b --factory-startup -P scripts/build_coffee_shop.py -- /tmp/coffee` with FFmpeg and cwebp installed. Three orthographic Cycles renders share the lighting and are packed in `public/textures/coffee.webp`. The seven panes share a local coordinate system. Each layer approximates one depth from the windows. The room is visible through the glazing and cannot be entered. It is not a survey of the actual interior.

## Erosion in the rock material

The 11 per-resort `slopes.jpg` files use the same Z11 elevations as the horizon and the existing inner Z14 height fields. Rebuild with `node scripts/build_ridge_mesh.mjs all /path/to/tiles --slopes` using the extra Shennongjia tiles described above. This mode writes only JPEG material data. Red and green encode downhill components in the local east and south directions. Blue describes the signed height difference relative to surrounding samples at two distances. The central 10.24 km has a 16 m pitch. The remaining samples cover the rest of the 56 km square. All measurements are made before mesh simplification. Shorter wavelengths use a separate repeat for rock detail.

The distributed slope materials also use a band-limited estimate of small snow undulations. Run `python scripts/ridge_normals.py /path/to/cover-cache` after fetching the winter bands, then `node scripts/build_ridge_mesh.mjs all /path/to/tiles --slopes --detail /path/to/cover-cache`. The [linear shape-from-shading approximation](https://cdn.aaai.org/AAAI/1988/AAAI88-146.pdf) uses the solar direction recorded in the Sentinel-2 item metadata. A single view cannot distinguish all material and terrain changes. The estimate is suppressed on non-snow pixels and on flat surfaces. It changes local normals and convexity for lighting, never the DEM, terrain collision or trail data. If the snow classification is absent the original slope field is retained.

The Jiangjunshan slope material also resolves smaller ridges from [Copernicus GLO-30](https://registry.opendata.aws/copernicus-dem/) accessed on 2026-12-13. Only surface gradients and openness are blended over the original outer vista. Its mesh and the playable elevation field are unchanged. [Data terms](https://dataspace.copernicus.eu/explore-data/data-collections/copernicus-contributing-missions/collections-description/COP-DEM).

produced using Copernicus WorldDEM-30 © DLR e.V. 2010-2014 and © Airbus Defence and Space GmbH 2014-2018 provided under COPERNICUS by the European Union and ESA; all rights reserved.

After the winter material build, run `python scripts/altay_light.py /path/to/cover-cache` and `node scripts/build_ridge_mesh.mjs jiangjunshan /path/to/tiles --slopes --detail /path/to/cover-cache --altay-light /path/to/cover-cache/jiangjunshan/altay_light.f32`. The offline intermediate is resampled to 20 m in the local frame. This does not increase the resolution of the source.

Run `node scripts/build_scree.mjs` with FFmpeg to rebuild the repeating slope and curvature texture from the existing Jikepulin height grid. This is the fallback for caches missing the per-resort slope material. It changes surface shading and the exposed-rock mask. Each resort still uses its own measured elevation for the skyline and playable terrain.

## Terrain and lighting references

The following Poly Haven assets are available under [CC0](https://polyhaven.com/license). The game serves the processed textures from its own public directory. No runtime requests go to Poly Haven.

| Asset | Author | Local use |
| --- | --- | --- |
| [Snow 01](https://polyhaven.com/a/snow_01) | Rob Tuytel | Packed ski run relief |
| [Snow 02](https://polyhaven.com/a/snow_02) | Rob Tuytel | Loose snow microrelief |
| [Aerial Rocks 02](https://polyhaven.com/a/aerial_rocks_02) | Rob Tuytel | Inner and outer mountain relief |
| [Snowy Field](https://polyhaven.com/a/snowy_field) | Andreas Mischok | Daytime sky and a shared environment for window and goggle reflections |

For a repeatable texture build use the original 1K OpenGL normal and displacement JPEGs for each surface, named `<asset>_nor_gl.jpg` and `<asset>_disp.jpg`, plus the tone-mapped `snowy_field.jpg`. Run `node scripts/pack_relief.mjs /path/to/source-directory` with FFmpeg on PATH. The script checks source hashes and packs normal X, normal Y and height into RGB. The snow and rock references illustrate material properties. They do not document terrain at the individual resorts. The panorama is an approximation for the surrounding light and reflection field. The visible topography still comes from each resort's elevation data.

The separation of local relief shading from distance-dependent atmospheric perspective was informed by [Physically Based Sky, Atmosphere and Cloud Rendering in Frostbite](https://media.contentapi.ea.com/content/dam/eacom/frostbite/files/s2016-pbs-frostbite-sky-clouds-new.pdf). OpenSki uses an inexpensive analytic approximation for aerial perspective.

## Seated lift rides and Jiangjunshan

The ride interiors, seats, roller assemblies and visitor centres use original procedural OpenSki geometry under the repository MIT license. They are assembled by `LiftKit.ts`, `LiftModels.ts` and `ResortCentres.ts` in `src/engine`. No photographic textures or resort logos were copied.

- The project brief transcribes [line 3](http://www.china-bnbr.com/product/47.html) (2018, 1,428.1 m, 406.1 m rise, 4 m/s, 60 six-seat chairs and 15 eight-seat cabins) and [line 5](http://www.china-bnbr.com/product/45.html) (2020, 2,741.7 m, 476.4 m rise, 5 m/s, 86 eight-seat cabins). The manufacturer pages could not be read independently for this revision. Counts cover the entire circuit.
- The [2022–23 resort update](https://www.go-ski.cn/hxzs/2029.html) describes lines 7 and 8, the A and B visitor centres, Guangmingding cafe and guest rooms, and four log houses about 500 m down 金光大道. The [Xinjiang government construction report](https://www.xinjiang.gov.cn/xinjiang/dzdt/202208/5238b55c4e784620be60cca654368869.shtml) documents the 23.5 m steel frame, three floors and second-floor entry and viewing deck. The brief also references [the construction coverage](https://cn.dailyeconomic.com/xj/2022/08/30/670.html) and specifies six floors and approximately 28,000 m² for the athletes’ centre.
- Building envelopes come from the local Jiangjunshan city export derived from [OpenStreetMap contributors](https://www.openstreetmap.org/copyright) under ODbL 1.0. The A and B hall anchors are (465.8, −1128) and (−580.7, 2254.1), the summit anchor is (1334.8, 203.7), and the three wings near (1063.5, −1434.4) come from the existing Altay campus plan in `CityBlocks.ts`. All centre identities at those envelopes are **inferred**, especially the athletes’ centre. The four detached cabin sites are **inferred** from trail distance and available clearance. Published gross floor areas describe complexes and are not footprint measurements.
- Facades, extensions, setbacks away from pistes and stations, cabin profiles, upholstery, frost, passengers, bubble fitment where unspecified, carrier ordering, station speeds and roller sound are **inferred**. The ski area's inherited panorama notes informed the timber gables and glazed halls. No new reference photograph was visually verified. The route and ground elevations still follow the local map and DEM. The published lift length sets the timetable.

- `LiftRiders.ts` poses the project's fitted rider meshes and existing clothing, ski and snowboard equipment in seat space. The loaded `skier_pro.glb`, `snowboarder_pro.glb`, `rider_kit.glb`, `snowboard_pro.glb` and `npc_ski.glb` keep their original credits. `LiftQueue.ts` reuses the standing guest pose. No new external models were imported.
- The forecourts use local terrain heights, station transforms, mapped halls at Songhua Lake, and resort landmark names and locations for the shared lodge kit. Entrance detailing, ramps, loading queues, windrows, ski racks, visitors and lighting are **inferred**. The isolated 36 m by 9.2 m footprint beyond Jiangjunshan B at (−387.5, 2689.2) retains the local map outline. Its low-rise height of 7.2 m is **inferred** and replaces a 27.4 m proxy.
