# Solar Visual Audit — `_reference/legacy-30k.html`

Exact line ranges for renderer/post setup, lighting/camera defaults, the
Solar System data definitions, and any custom post-processing — located via
`_reference/migration-map.md` plus targeted `grep`/range reads only.
**No `src/` code was modified for this audit** (see §5 for observed deltas).

- Source: `_reference/legacy-30k.html` — 1,185,747 bytes, 29,477 lines (split count)
- SHA-256: `44DC5200167CCFBC728BD4A961D79E687D45201EFF259DA9990050333D0B3069`
- Three.js version: **0.170.0** via CDN import map, lines **192–199** (`three` → `three@0.170.0/build/three.module.js`, `three/addons/` → `examples/jsm/` at line 196)

---

## 1. WebGLRenderer & post-processing setup

Renderer setup is one contiguous block in the core module
(`<script type="module">`, lines **22653–23771**), inside `initAbyssalCore()`:

| Lines | Item | Exact values |
|---|---|---|
| 22653–22654 | Core module + import | `<script type="module">`, `import * as THREE from 'three'` — the **only** three import in the file |
| 22662–22667 | `new THREE.WebGLRenderer({...})` | `antialias: true`, `powerPreference: 'high-performance'`, `alpha: false`, `logarithmicDepthBuffer: true` |
| 22668–22672 | Failure path | catch → `#webgl-fallback` shown, init aborted |
| 22674–22677 | Context check | `renderer.getContext()` falsy → fallback |
| 22679 | DPR cap constant | `const maxDpr = 2;` (flat cap 2, not quality-tiered) |
| 22680 | `renderer.setPixelRatio(...)` | `Math.min(window.devicePixelRatio || 1, maxDpr)` |
| 22681 | `renderer.setSize(...)` | `window.innerWidth, window.innerHeight` |
| **22682** | **Tone mapping** | `renderer.toneMapping = THREE.ACESFilmicToneMapping;` |
| **22683** | **Exposure** | `renderer.toneMappingExposure = 1.06;` |
| **22684** | **Shadows** | `renderer.shadowMap.enabled = false;` — the only `shadowMap` hit in the file; `shadowMap.type` is never set |
| 22685 | Attach | `container.appendChild(renderer.domElement);` |

- **`outputColorSpace`: never assigned anywhere** (0 grep hits). The r170
  default (`SRGBColorSpace`) therefore stands. The only explicit colour-space
  settings in the legacy are on canvas textures: factory map returns set
  `map.colorSpace = THREE.SRGBColorSpace` (line 24889) and emissive map
  likewise (line 24893), ring texture line 24933.
- **EffectComposer / UnrealBloomPass: none.** Zero hits for `EffectComposer`,
  `UnrealBloomPass`, `RenderPass`, `ShaderPass`, `OutputPass`, `FXAA`,
  `SMAA`, `composer`, `bloom`, `postprocess` (case-insensitive) in code. The
  sole "blooming" hit is prose in a data description at line 13629.
- The frame renders **directly**: `renderer.render(scene, camera);` at
  **line 23760**, last statement of `animate` (23726–23761). No composer, no
  passes, no render targets in the display path.

**Renderer summary range: lines 22662–22685** (constructor 22662–22667,
pixel-ratio/size/tone/shadow 22679–22684).

## 2. Scene lighting & camera defaults

### Camera & scene (core module)

| Lines | Item | Exact values |
|---|---|---|
| 22687–22688 | Scene background | `scene.background = new THREE.Color(0x02050c)` |
| **22691** | **Camera constructor** | `new THREE.PerspectiveCamera(60, window.innerWidth / window.innerHeight, 0.1, 160000)` — **fov 60, near 0.1, far 160000** |
| 22692–22693 | Initial pose | `camera.position.set(14, 13, 46); camera.lookAt(0, 0, 0);` |
| 22695–22706 | `config` defaults object | `PRIMARY_SYSTEM_ORIGIN (4200,120,2600)`, `DEFAULT_CAMERA_POS (14,13,46)`, `DEFAULT_MOVE_SPEED 24`, `MIN_MOVE_SPEED 1.5`, `MAX_MOVE_SPEED 250000`, `BOOST_MULTIPLIER 3.4`, `BOOST_TARGET_MULTIPLIER 4.0`, `DAYS_PER_REAL_SECOND 1.0`, `PALETTE { void 0x02050c, cyan 0x4de8e0, teal 0x1fa8b8, violet 0x8b6cff, gold 0xe8b95a }` |

Note: the camera sits near the origin (14,13,46); the "Solar System
(4200,120,2600)" position in the line-22690 comment is the canonical sector
origin rebased by the floating-origin system, not the camera transform.

### Solar-relevant lighting

| Lines | Item | Exact values |
|---|---|---|
| **25110–25111** | Solar ambient light (`installStarSystems`) | `new THREE.AmbientLight(0x182b42, 0.58)` added to the star-systems root group |
| 25179 (defaults) | `createStar` light params | `lightIntensity = 0, lightDistance = 420` (destructured defaults) |
| **25322–25325** | Per-star `PointLight` (in `createStar`) | `new THREE.PointLight(colorCore, lightIntensity, lightDistance, 0.35)` — colour = star core colour, **decay 0.35**; registered with range `Math.max(900, lightDistance * 2.4)` |
| 25430–25439 | **Sun spec** (the actual solar light) | `radius: 6.5`, `colorCore: 0xfff8df`, `colorEdge: 0xff8c28`, `colorCorona: 0xffc864`, **`lightIntensity: 4.5`, `lightDistance: 650`** → PointLight(0xfff8df, 4.5, 650, 0.35), culling range 1560 |
| 23012–23039 | Light manager (`lights`) | `register(light, maxRange = 650, sectorCanonical = null)`; `update()` toggles `light.visible` by sector visibility / camera distance ≤ maxRange; called from `animate` at line 23747 (`lights.update()`) |

- **No `DirectionalLight`, `HemisphereLight`, or `SpotLight` anywhere** in the
  file (0 hits). The only other `PointLight` constructions are exotic-object
  lights, out of solar scope: lines 26172 (0x7dd3fc, 3.2, 180), 26300
  (0xffcf88, 3.8, 220), 26465 (0x4de8e0, 1.4, 65), 26607 (0x4de8e0, 2.0, 140).
- Planet/star shaders and `MeshStandardMaterial`s are lit solely by the
  ambient + per-star point lights above; there is no environment map.

## 3. Solar System data definitions

There are **two** definitions: (a) the embedded JSON data base consumed as a
catalog, and (b) the runtime spec objects in `installStarSystems` that
actually build the scene. Both are indexed below.

### 3a. Data-base JSON entries

Block: `<script type="application/json" id="abyssal-data-base">`, lines
**330–22647** (migration map Overview). It contains **29 objects with
`system: "Solar System"`**. The core 19 are one contiguous run, lines
**372–1089** (entry start = the `{` line; `"id"` line per migration-map C4):

| id | Entry lines | `"id"` line | physical (verbatim fields) | viewDistance / viewOffset |
|---|---|---:|---|---|
| sun | 372–411 | 388 | distanceLy 0, massSolar 1, radiusKm 696340, spectral "G2V (5,778 K)" | 36 / [0.28,0.34,0.9] |
| mercury | 412–451 | 427 | semiMajorAxisAU 0.387, periodDays 88, eccentricity 0.206, inclinationDeg 7, moonsCount 0 | 5.5 / [0.52,0.28,0.8] |
| venus | 452–491 | 467 | semiMajorAxisAU 0.723, periodDays 224.7, eccentricity 0.007, inclinationDeg 3.39, moonsCount 0 | 7.5 / [0.52,0.28,0.8] |
| earth | 492–532 | 507 | semiMajorAxisAU 1, periodDays 365.25, eccentricity 0.017, inclinationDeg 0, moonsCount 1 | 8.5 / [0.62,0.24,0.74] |
| mars | 533–572 | 548 | semiMajorAxisAU 1.524, periodDays 687, eccentricity 0.094, inclinationDeg 1.85, moonsCount 2 | 6.5 / [0.52,0.28,0.8] |
| ceres | 573–610 | 587 | semiMajorAxisAU 2.77, periodDays 1680, eccentricity 0.076, inclinationDeg 10.6 | 5 / [0.52,0.28,0.8] |
| jupiter | 611–650 | 626 | semiMajorAxisAU 5.2, periodDays 4331, eccentricity 0.049, inclinationDeg 1.31, moonsCount 95 | 25 / [0.46,0.2,0.86] |
| saturn | 651–690 | 666 | semiMajorAxisAU 9.57, periodDays 10747, eccentricity 0.052, inclinationDeg 2.49, moonsCount 146 | 26 / [0.55,0.34,0.76] |
| uranus | 691–730 | 706 | semiMajorAxisAU 19.17, periodDays 30589, eccentricity 0.047, inclinationDeg 0.77, moonsCount 28 | 16 / [0.65,0.32,0.69] |
| neptune | 731–770 | 746 | semiMajorAxisAU 30.18, periodDays 59800, eccentricity 0.01, inclinationDeg 1.77, moonsCount 16 | 15 / [0.48,0.25,0.84] |
| pluto | 771–810 | 786 | semiMajorAxisAU 39.6, periodDays 91000, eccentricity 0.252, inclinationDeg 17.1, moonsCount 5 | 5.5 / [0.52,0.28,0.8] |
| moon | 811–845 | 824 | semiMajorAxisKm 384400, periodDays 27.322 | 4.5 / [0.52,0.26,0.81] |
| io | 846–880 | 859 | semiMajorAxisKm 421700, periodDays 1.769 | 4.5 / [0.52,0.26,0.81] |
| europa | 881–915 | 894 | semiMajorAxisKm 671034, periodDays 3.551 | 4.5 / [0.52,0.26,0.81] |
| ganymede | 916–950 | 929 | semiMajorAxisKm 1070412, periodDays 7.155 | 4.5 / [0.52,0.26,0.81] |
| callisto | 951–985 | 964 | semiMajorAxisKm 1882700, periodDays 16.689 | 4.5 / [0.52,0.26,0.81] |
| enceladus | 986–1019 | 998 | semiMajorAxisKm 238037, periodDays 1.37 | 4.2 / [0.52,0.26,0.81] |
| titan | 1020–1054 | 1033 | semiMajorAxisKm 1221870, periodDays 15.95 | 5.5 / [0.52,0.26,0.81] |
| charon | 1055–1089 | 1068 | semiMajorAxisKm 19640, periodDays 6.387 | 4 / [0.52,0.26,0.81] |

Remaining Solar System objects in the same JSON block:

| id | Entry lines | physical summary |
|---|---|---|
| solar-asteroid-belt | 3363–3392 | innerAU 2.2, outerAU 3.2 |
| kuiper-belt | 3393–3422 | innerAU 30, outerAU 50 |
| haumea | 13733–13777 | AU 43.1, periodDays 103000, inclinationDeg 28.2, eccentricity 0.194 |
| makemake | 13778–13821 | AU 45.6, periodDays 112000, eccentricity 0.159, inclinationDeg 29 |
| eris | 13822–13865 | AU 67.9, periodDays 205000, eccentricity 0.438, inclinationDeg 43.9 |
| jwst-l2 | 13866–13908 | AU 1.01, distanceFromEarthKm 1500000, periodDays 365.25 |
| voyager-1 | 13909–13949 | distanceKm 25902000000, distanceLightDays 1 |
| voyager-2 | 13950–13990 | distanceAU 143.05, speedAUPerYear 3.1 |
| parker-solar-probe | 13991–14032 | AU 0.388, perihelionMilesFromSurface 3800000, maxSpeedMph 430000 |
| bennu-osiris-rex | 14033–14077 | AU 1.13, eccentricity 0.204, inclinationDeg 6.03, diameterM 490, periodDays 437 |

Note: JSON entries define **no rings and no per-body render radii** — those
live only in the runtime specs (§3b). Legacy JSON AU/period values are
rounded (e.g. Jupiter 5.2 AU / 4331 d, Neptune 30.18 AU / 59800 d, Pluto
39.6 AU / 91000 d); `src/data/astronomy-facts.json` already supersedes them
with precise values (5.204 AU / 4332.59 d, 30.069 AU / 60182 d, 39.482 AU /
90560 d).

### 3b. Runtime spec objects (what actually builds the scene)

All in `installStarSystems` (module lines 25099–25778). Orbital math:
`solarAUtoRender` **25113** (`10 + 26·AU^0.62`), `solveKepler` 25115–25122,
`computeOrbitalPosition` 25124–25136 (Kepler solve with e, i, ω, Ω),
`createOrbitLine` from 25138 (default `orbitCol 0x4de8e0`, opacity 0.22, 128 segments).

**Sun spec — lines 25430–25439** (`solGroup.add(createStar({...}))`):
`radius: 6.5`, `colorCore: 0xfff8df`, `colorEdge: 0xff8c28`,
`colorCorona: 0xffc864`, `lightIntensity: 4.5`, `lightDistance: 650`,
`viewDistance: 36`, `viewOffset: [0.28, 0.34, 0.90]`.

**`solarPlanets` array — lines 25441–25452**, one object per line
(fields: `au, period, e, iDeg, r, tiltDeg, m0, rot, orbitCol, clouds, atmo, viewDist, moons`):

| Line | id | au | period | e | iDeg | r | tiltDeg | m0 | rot |
|---:|---|---:|---:|---:|---:|---:|---:|---:|---:|
| 25442 | mercury | 0.387 | 88.0 | 0.206 | 7.0 | 0.85 | 0.03 | 0.3 | 0.06 |
| 25443 | venus | 0.723 | 224.7 | 0.007 | 3.39 | 1.42 | 177.3 | 1.9 | -0.02 |
| 25444 | earth | 1.000 | 365.25 | 0.017 | 0.0 | 1.50 | 23.44 | 3.2 | 0.42 |
| 25445 | mars | 1.524 | 687.0 | 0.094 | 1.85 | 1.05 | 25.19 | 4.5 | 0.40 |
| 25446 | ceres | 2.77 | 1680.0 | 0.076 | 10.6 | 0.48 | 4.0 | 2.5 | 0.65 |
| 25447 | jupiter | 5.20 | 4331.0 | 0.049 | 1.31 | 5.2 | 3.13 | 0.8 | 0.85 |
| 25448 | saturn | 9.57 | 10747.0 | 0.052 | 2.49 | 4.4 | 26.73 | 2.9 | 0.78 |
| 25449 | uranus | 19.17 | 30589.0 | 0.047 | 0.77 | 3.1 | 97.77 | 4.2 | -0.5 |
| 25450 | neptune | 30.18 | 59800.0 | 0.010 | 1.77 | 3.0 | 28.32 | 5.6 | 0.56 |
| 25451 | pluto | 39.48 | 90560.0 | 0.249 | 17.16 | 0.65 | 122.5 | 1.1 | -0.15 |

Visual parameters per planet (same lines): `orbitCol` mercury `0x9ca3af`,
venus `0xfcd34d`, earth `0x38bdf8`, mars `0xe87948`, ceres `0x94a3b8`,
jupiter `0xe8b95a`, saturn `0xfde68a`, uranus `0x67e8f9`, neptune `0x3b82f6`,
pluto `0xcbd5e1`. Clouds: venus + earth only. `atmo: false` for mercury and
ceres; otherwise `{color, intensity}` = venus `0xf6cf74/1.05`, earth
`0x4fb8ff/1.0`, mars `0xe68b5a/0.45`, jupiter `0xe8c48e/0.72`, saturn
`0xf2d99b/0.65`, uranus `0x99f6e4/0.78`, neptune `0x60a5fa/0.85`, pluto
`0xa5d8ff/0.35`. `viewDist`: mercury 5.5, venus 7.5, earth 8.5, mars 6.5,
ceres 5.0, jupiter 25, saturn 26, uranus 16, neptune 15, pluto 5.5.

**Ring parameters** (in the same array lines; consumed by factory lines
25048–25066, texture generator 24916–24935):
- Saturn (line 25448): `rings: { inner: 6.1, outer: 10.8, color: 0xe8dcc2, opacity: 0.94 }` (Cassini gap at u 0.58–0.66 in the texture)
- Uranus (line 25449): `rings: { inner: 4.4, outer: 5.8, color: 0x678a96, opacity: 0.38 }`
- No other solar planet has rings in the legacy specs.

**Wiring loop — lines 25454–25469**: orbit `{ a: solarAUtoRender(p.au), e: p.e,
i: degToRad(p.iDeg), omega: (m0·0.7) mod 2π, lan: (m0·0.4) mod 2π, period: p.period, m0 }`;
orbit opacity 0.22 (0.14 for ceres/pluto); spec seed `Math.round(p.au·1000)+17`,
`eagerBake: true`, `radius: p.r`, `axialTilt: degToRad(p.tiltDeg)`,
`rotationSpeed: p.rot`, `rings: p.rings`, `atmosphere: p.atmo`, `clouds: p.clouds`.

**Moon runtime specs** (all `addOrbitingBody` with `parentGroup` = planet group):
- Moon: **25471–25481** — orbit `a 4.6, e 0.0549, i 5.145°, period 27.322`, spec `r 0.42, seed 1001, atmosphere: false`
- Phobos/Deimos: **25483–25492** — `{r 0.16, a 2.3, period 0.319, km 9376}`, `{r 0.12, a 3.4, period 1.263, km 23463}`
- Galileans: **25493–25504** — io `{r 0.46, a 7.4, period 1.769, km 421700}`, europa `{r 0.42, a 9.6, period 3.551, km 671034}`, ganymede `{r 0.64, a 12.2, period 7.155, km 1070412}`, callisto `{r 0.58, a 15.4, period 16.689, km 1882700}`
- Saturn minor moons (all `preset: 'enceladus'`): **25505–25516** — mimas `{r 0.24, a 11.2, period 0.942}`, tethys `{r 0.34, a 13.8, period 1.888}`, dione `{r 0.36, a 15.0, period 2.737}`, rhea `{r 0.44, a 18.2, period 4.518}`
- Enceladus: **25517** (single line) — `a 12.6, period 1.37, r 0.38, seed 601`, atmo `0xa5f3fc/0.45`
- Titan: **25518** (single line) — `a 16.4, period 15.95, r 0.72, seed 602`, atmo `0xf59e0b/1.15`
- Charon: **25519** (single line) — `a 2.6, period 6.387, r 0.34, seed 901`, `atmosphere: false`

## 4. Custom post-processing shaders / colour grading

**None exist.** Evidence:

- Zero code hits for `EffectComposer`, `UnrealBloomPass`, `RenderPass`,
  `ShaderPass`, `OutputPass`, `FXAA*`, `SMAA*`, `BokehPass`, `AfterimagePass`,
  `composer`, `bloom`, `postprocess`/`post-processing` (case-insensitive).
- The import map (lines 192–199) defines a `three/addons/` mapping (line 196)
  but **no module imports any addon** — the only matches for `three/addons` /
  `Pass` are the mapping line itself. Every module imports only
  `import * as THREE from 'three'` (e.g. line 22654).
- Display path is a single direct call: `renderer.render(scene, camera)` at
  **line 23760** in `animate` (23726–23761). No render targets, no fullscreen
  passes, no composer `render()` anywhere.
- All 59 GLSL shader properties / 29 `ShaderMaterial` sites indexed in
  migration-map §B are **surface/sky shaders** (dome 23809, starfield 23938,
  nebula 24020, atmosphere 24938, Sun core 25193, corona 25255, …) — none is a
  post pass (no `ShaderPass`, no screen-space quad shader).
- The entire colour pipeline is therefore: **ACES filmic tone mapping
  (22682) × exposure 1.06 (22683) + default sRGB output (never overridden) +
  sRGB canvas textures**, with no grading LUT/vignette/grain stage.

## 5. Migration deltas observed (NOT applied — audit only)

For a future alignment task; no `src/` changes were made here:

| Aspect | Legacy (this audit) | Current `src/` (for comparison) |
|---|---|---|
| Tone mapping | ACESFilmic, exposure 1.06 (22682–22683) | `Engine` sets no tone mapping (three default) |
| Output colour space | unset → r170 default SRGB | unset (three 0.187 default SRGB) — equivalent |
| Shadows | disabled (22684) | never enabled — equivalent |
| Antialias / logarithmic depth | true / true (22663, 22666) | true / true in `Engine` — equivalent |
| DPR cap | flat 2.0 (22679–22680) | QualityProfile: 2.0 desktop / 1.5 mobile |
| Camera | fov 60, 0.1–160000, pos (14,13,46) | dynamic fov 50/72 (aspect), 0.1–100000 |
| Ambient light | 0x182b42, 0.58 (25110) | 0x8899bb, 0.35 |
| Sun point light | 0xfff8df, 4.5, distance 650, decay 0.35 (25323 + spec 25433) | 0xfff1d6, 2.2, distance 0, decay 0 |
| Sun radius / colours | r 6.5; core 0xfff8df, edge 0xff8c28, corona 0xffc864 (25432) | r 11; core 0xffe9a8, edge 0xff8c28, corona 0xffa040 |
| Planet radii | authored `r` per planet (25442–25451, Earth 1.5 … Jupiter 5.2) | radiusKm curve (Earth ≈3.05, Jupiter ≈9.3) |
| Post-processing | none | none — equivalent |
