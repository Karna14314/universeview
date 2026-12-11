# Exact Port Blueprint — `_reference/legacy-30k.html`

> Source of truth: `_reference/legacy-30k.html` (29,477 lines, READ-ONLY).
> Index map: `_reference/migration-map.md`.
> This blueprint records verbatim code references, exact numbers, and line ranges for every system not yet faithfully ported into `src/`.

---

## 1. Exact World Coordinates, Scale & Spacing Constants

### 1.1 Architecture: Single Continuous 3D Space with Double-Precision Floating Origin

Unlike `src/core/WorldManager.ts` (which disposes the active `IUniverse` and mounts a single isolated realm at `(0, 0, 0)`), `_reference/legacy-30k.html` places **all realms and sectors in one continuous 3D coordinate space** using a floating origin (`origin = { x: 4200, y: 120, z: 2600 }`) and distance-based sector culling (`universe.attachSector` / `syncSector` / `rebaseTo`).

- **Camera & Renderer Initialization** (`22662–22693`):
  - `WebGLRenderer`: `{ antialias: true, powerPreference: 'high-performance', alpha: false, logarithmicDepthBuffer: true }`
  - `renderer.toneMapping = THREE.ACESFilmicToneMapping; renderer.toneMappingExposure = 1.06;`
  - `scene.background = new THREE.Color(0x02050c);`
  - `camera = new THREE.PerspectiveCamera(60, window.innerWidth / window.innerHeight, 0.1, 160000);`
  - `camera.position.set(14, 13, 46); camera.lookAt(0, 0, 0);`
- **Core `config` Constants** (`22695–22706`):
  ```js
  PRIMARY_SYSTEM_ORIGIN: new THREE.Vector3(4200, 120, 2600),
  NACRE_ORIGIN: new THREE.Vector3(0, 0, 0),
  DEFAULT_CAMERA_POS: new THREE.Vector3(14, 13, 46),
  DEFAULT_MOVE_SPEED: 24,
  MIN_MOVE_SPEED: 1.5,
  MAX_MOVE_SPEED: 250000,
  BOOST_MULTIPLIER: 3.4,
  BOOST_TARGET_MULTIPLIER: 4.0,
  DAYS_PER_REAL_SECOND: 1.0,
  PALETTE: { void: 0x02050c, cyan: 0x4de8e0, teal: 0x1fa8b8, violet: 0x8b6cff, gold: 0xe8b95a }
  ```
- **Floating Origin & Sector Coordinator (`universe`)** (`22822–22974`):
  - Initial `origin`: `{ x: 4200, y: 120, z: 2600 }` (`22822`)
  - Initial `layers`: `{ real: true, theoretical: false, imaginary: false }` (`22825`)
  - `attachSector(group, cx, cy, cz, opts)` (`22857–22872`): default `maxRenderDist: 210000`, `minRenderDist: 0`, `layer: 'real'`
  - `syncSector(rec)` (`22873–22897`): sets `rec.group.position.set(cx - origin.x, cy - origin.y, cz - origin.z)`, computes `dist = Math.hypot(dx, dy, dz)`, toggles `rec.group.visible = layerOk && dist <= rec.maxRenderDist && dist >= rec.minRenderDist`, triggers `onFirstVisible()` once for deferred hydration (`queueHydration`, 1 job/frame in `animate()` at `23731–23735`).
  - Auto-rebase threshold in `updateCameraMovement` (`23632`): `if (camera.position.lengthSq() > 36000000) universe.rebaseToCamera();` (i.e. `> 6000` units from floating origin).
  - Auto-rebase in `warpState` transit (`28952`): `if (Math.hypot(curX - origin.x, curY - origin.y, curZ - origin.z) > 6000) universe.rebaseTo(curX, curY, curZ);` and on arrival (`28957`): `universe.rebaseTo(warpState.targetCanon.x, warpState.targetCanon.y, warpState.targetCanon.z);`.
  - Auto-rebase in `dollyTarget` (`28495`): `if (Math.hypot(nx - origin.x, ny - origin.y, nz - origin.z) > 12000) universe.rebaseTo(nx, ny, nz);`.
- **Adaptive Frustum & Sector Label** (`23635–23661`):
  - Updates every `0.12s`:
  - `targetNear = dist > 5000 ? THREE.MathUtils.clamp(dist * 0.0012, 0.25, 18.0) : 0.1`
  - `targetFar = dist > 40000 ? 650000 : (dist > 3000 ? 320000 : 180000)`
  - Sector HUD label thresholds: `dist < 4500` → sector label; `isGal && dist < 90000` → galaxy label; `dist < 48000` → `'Milky Way Sector'`; else `'Intergalactic Deep Space'`.

### 1.2 Distance & Scale Formulas

- **Solar System AU → Render Units**:
  - `solarAUtoRender(au)` (`25113`, also `solarAU` at `28091`):
    ```js
    return 10.0 + 26.0 * Math.pow(Math.max(0.01, au), 0.62);
    ```
- **Celestial Sphere & Skybox Radii** (`installDeepSpace`, `23808–24450`):
  - Deep-space dome: `SphereGeometry(95000, 32, 24)` (`23808`)
  - Hipparcos stars (`hipCount` from `#abyssal-hipparcos-stars`): `r = 53200 + (i % 17) * 140` (`23888`)
  - Background faint stars (`starCount - hipCount`): `r = 56000 + Math.random() * 28000` (`23905`), tilted by `galTilt = new THREE.Euler(0.32, 0.0, -0.35)` (`23878`)
  - Celestial grid / constellations / ecliptic / named stars radius: `gridR = 54000` (`24059`), `raDecToVec` default `r = gridR * 0.99` (`24102`), borders `gridR * 0.992` (`24170`)
  - Extragalactic proxy billboard shell: `proxyShellRadius = 62000` (`24386`)
  - Near-camera interstellar dust box: `dustBox = 240`, `dustCount = 460`, visible when `closest < 7500` (`24449–24514`)

### 1.3 Complete Spatial Layout Table (All Canonical `(x, y, z)` Coordinates)

#### Solar System & Nearby Star Systems (`25427–25760`, `25853–25882`, `28090–28152`)

| Sector / Object | Layer | Canonical `(x, y, z)` | `maxRenderDist` | Line |
|---|---|---|---:|---:|
| `solar-system` (`solCanon`) | `real` | `[4200, 120, 2600]` | `38000` | `25427–25428` |
| `solMinorGroup` (Asteroid/Kuiper belts) | `real` | `[4200, 120, 2600]` | `32000` | `25853` |
| `solar-addons` (Voyager 1/2, JWST, PSP, TNOs) | `real` | `[4200, 120, 2600]` | `38000` | `28090` |
| `alpha-centauri-system` (`acCanon`) | `real` | `[5200, 210, 3400]` | `24000` | `25525–25526` |
| `sirius-system` (`sirCanon`) | `real` | `[3100, -160, 4100]` | `24000` | `25538–25539` |
| `albireo-system` (`albCanon`) | `real` | `[7100, 490, 3800]` | `24000` | `25547–25548` |
| `trappist-1-system` (`trapCanon`) | `real` | `[6600, -320, 1900]` | `22000` | `25556–25557` |
| `55-cancri-system` (`c55Canon`) | `real` | `[5850, -520, 5400]` | `22000` | `25572–25573` |
| `hd-189733-system` (`hdCanon`) | `real` | `[4800, 620, 7200]` | `18000` | `25586–25587` |
| `51-pegasi-system` (`p51Canon`) | `real` | `[3900, -480, 5900]` | `18000` | `25592–25593` |
| `hr-8799-system` (`hrCanon`) | `real` | `[7900, -820, 6700]` | `22000` | `25598–25599` |
| `kepler-16-system` (`kepCanon`) | `real` | `[8400, 650, -1400]` | `22000` | `25611–25612` |
| `kepler-47-system` (`k47Canon`) | `real` | `[11200, 1100, -2900]` | `22000` | `25621–25622` |
| `kepler-186-system` (`k186Canon`) | `real` | `[9600, -450, 2100]` | `18000` | `25637–25638` |
| `kepler-442` | `real` | `[12800, -300, 3200]` | `18000` | `25646` |
| `kepler-62` | `real` | `[13600, -500, 2600]` | `18000` | `25648` |
| `lhs-1140` | `real` | `[14400, -200, 3800]` | `18000` | `25651` |
| `toi-700` | `real` | `[15200, -400, 4400]` | `18000` | `25653` |
| `k2-18` | `real` | `[16000, -100, 5000]` | `18000` | `25655` |
| `kepler-22` | `real` | `[16800, 300, 5600]` | `18000` | `25657` |
| `kepler-452` | `real` | `[17600, 500, 6200]` | `18000` | `25659` |
| `kepler-1649` | `real` | `[18400, -600, 6800]` | `18000` | `25661` |
| `kepler-1229` | `real` | `[19200, -800, 7400]` | `18000` | `25663` |
| `hl-tauri-system` (`hlCanon`) | `real` | `[9100, 940, 4600]` | `20000` | `25675–25676` |
| `wasp-121` | `real` | `[9800, -1150, 7900]` | `28000` | `28144` |
| `pds-70` | `real` | `[10800, 1280, -6400]` | `28000` | `28152` |
| `betelgeuse-system` (`betelCanon`) | `real` | `[10200, -680, 5200]` | `22000` | `25699–25700` |
| `rigel-system` (`rigelCanon`) | `real` | `[11400, -920, 6100]` | `22000` | `25705–25706` |
| `wr-124-system` (`wrCanon`) | `real` | `[19200, 1450, -8200]` | `24000` | `25709–25710` |
| `nacre-system` (`nacreCanon`) | `imaginary` | `[-36000, -2400, -28000]` | `26000` | `25730–25731`, `25882` |
| `vespers-lantern-system` (`vesperCanon`) | `imaginary` | `[-25800, -1800, -19600]` | `20000` | `25752–25753` |
| `twinwake-system` (`twinwakeCanon`) | `imaginary` | `[-28200, 1600, -21400]` | `20000` | `25758–25759` |

#### Exotic Objects, Black Holes, Wormholes & Imaginary Realms (`26110–27364`, `28160–28274`)

| Sector / Object | Layer | Canonical `(x, y, z)` | `maxRenderDist` | Line |
|---|---|---|---:|---:|
| `vela-pulsar` | `real` | `[-1400, -320, 2100]` | `12000` | `27173` |
| `psr-b1257-12-sector` (Lich) | `real` | `[13200, 1450, 3200]` | `22000` | `26169–26170` |
| `crab-pulsar-sector` | `real` | `[14500, 1200, 6800]` | `24000` | `26189` |
| `cygnus-x1-sector` | `real` | `[15800, 820, -4500]` | `24000` | `26135–26136` |
| `sagittarius-a-star-sector` | `real` | `[24000, -300, -18000]` | `48000` | `26110` |
| `sgr-1806-20-sector` (Magnetar) | `real` | `[28500, -520, -21400]` | `24000` | `26207` |
| `morris-thorne-sector` | `theoretical` | `[27600, -1450, -23500]` | `22000` | `26231` |
| `gargantua-blanet-sector` | `theoretical` | `[-18500, 1400, -19800]` | `24000` | `26296–26297` |
| `the-seam-sector` | `theoretical` | `[-31000, 3200, 22000]` | `28000` | `26307` |
| `counter-sink-sector` (White Hole) | `theoretical` | `[34000, 4100, -24000]` | `28000` | `26337` |
| `the-cold-threshold-sector` (TDE) | `theoretical` | `[32000, 4200, 16500]` | `28000` | `26359` |
| `the-borrowed-star-sector` | `theoretical` | `[28200, 2450, -21600]` | `22000` | `26369–26370` |
| `wormhole-alpha` | `theoretical` | `[-29500, 1800, 26000]` | `28000` | `27362` |
| `wormhole-beta` | `theoretical` | `[38500, -2600, -31000]` | `28000` | `27363` |
| `alcubierre-warp-bubble` | `theoretical` | `[-36500, 5200, 29000]` | `28000` | `28184` |
| `cosmic-string` | `theoretical` | `[42000, -7800, 31000]` | `34000` | `28195` |
| `thorne-zytkow-object` | `theoretical` | `[34500, 2900, 24500]` | `60000` | `28207` |
| `kugelblitz-horizon` | `theoretical` | `[-41000, -4200, 34000]` | `60000` | `28220` |
| `matrioshka-brain` | `theoretical` | `[46500, 6100, -29500]` | `65000` | `28231` |
| `primordial-black-hole` | `theoretical` | `[-33500, -5600, -39000]` | `60000` | `28247` |
| `strange-quark-star` | `theoretical` | `[39000, -3400, -42000]` | `60000` | `28255` |
| `gravastar-condensate` | `theoretical` | `[-47000, 4800, -35000]` | `60000` | `28266` |
| `string-fuzzball` | `theoretical` | `[51000, -6400, 38000]` | `60000` | `28274` |
| `the-quiet-engine-sector` | `imaginary` | `[-22500, 2800, -18500]` | `24000` | `26417` |
| `bellwether-sector` | `imaginary` | `[31400, -1800, 22800]` | `20000` | `26423` |
| `choir-of-needles-sector` | `imaginary` | `[-26800, 2200, 17400]` | `22000` | `26438` |
| `hush-sector` | `imaginary` | `[-17600, -1200, -13800]` | `28000` | `26462–26463` |
| `the-binary-abyss-sector` | `imaginary` | `[-27200, 2100, -24400]` | `24000` | `26471` |
| `the-glass-cathedral-sector` | `imaginary` | `[-28400, -1640, 21800]` | `22000` | `26511` |
| `the-drowned-sun-sector` | `imaginary` | `[26400, -2200, -25200]` | `22000` | `26563` |
| `the-wandering-choir-sector` | `imaginary` | `[-27200, 2600, 18600]` | `22000` | `26606` |
| `the-pelagic-nursery-sector` | `imaginary` | `[29800, -1800, 24400]` | `22000` | `26619` |
| `the-impossible-orbit-sector` | `imaginary` | `[-24800, -1900, -24200]` | `22000` | `26632` |
| `the-silent-observatory-sector` | `imaginary` | `[-48000, 9500, 62000]` | `120000` | `26646` |
| `the-pendulum-court-sector` (Exotics) | `imaginary` | `[-29400, 2900, 14200]` | `22000` | `26674–26675` |
| `parallel-earths` | `imaginary` | `[-19500, 2400, -15500]` | `12000` | `26690–26691` |
| `lantern-reef` (Cosmic Expansion) | `imaginary` | `[30400, 2600, -24200]` | `18000` | `26777–26778` |
| `pendulum-court` (Cosmic Expansion) | `imaginary` | `[-31600, 2800, 16400]` | `18000` | `26842–26843` |
| `last-aperture` (Cosmic Expansion) | `imaginary` | `[29500, 3600, -21200]` | `18000` | `26956–26957` |
| `borrowed-star` (Cosmic Expansion) | `imaginary` | `[-26400, 2400, 20600]` | `18000` | `26998–26999` |

#### Galaxies, Nebulae, Clusters & Multiverse (`27123–27257`, `27710–27912`, `28160–28173`)

| Sector / Object | Layer | Canonical `(x, y, z)` | `maxRenderDist` | Line |
|---|---|---|---:|---:|
| `orion-spur` | `real` | `[3200, 120, 1900]` | `160000` | `27733–27735` |
| `orion-nebula` | `real` | `[20000, -1500, 12000]` | `90000` | `27897` |
| `carina-nebula` | `real` | `[21500, -1800, 14200]` | `56000` | `28160` |
| `eagle-nebula` | `real` | `[22000, -1000, 15000]` | `90000` | `27898` |
| `crab-nebula` | `real` | `[24000, -2000, 18000]` | `90000` | `27899` |
| `ring-nebula` | `real` | `[26000, -500, 21000]` | `90000` | `27900` |
| `helix-nebula` | `real` | `[28000, -800, 24000]` | `90000` | `27901` |
| `pleiades` | `real` | `[30000, 500, 27000]` | `90000` | `27902` |
| `omega-centauri` | `real` | `[32000, -1200, 30000]` | `90000` | `27903` |
| `milky-way` | `real` | `[24000, -300, -18000]` | `230000` | `27710–27712` |
| `lmc` (Tarantula at `[+3400, +220, -1800]`) | `real` | `[-95000, -82000, 105000]` | `230000` | `27754–27759` |
| `smc` | `real` | `[-128000, -96000, 126000]` | `230000` | `27766–27768` |
| `andromeda-m31` (M32 `[+16000,-8000,+14000]`, M110 `[-24000,+15000,-18000]`) | `real` | `[420000, 140000, -680000]` | `235000` | `27775–27782` |
| `triangulum-m33` (NGC 604 `[+7800,+140,-5400]`) | `real` | `[540000, 65000, -760000]` | `230000` | `27790–27795` |
| `centaurus-a` | `real` | `[-480000, -220000, -880000]` | `230000` | `27803–27805` |
| `sombrero-m104` | `real` | `[880000, -180000, -1450000]` | `235000` | `27824–27826` |
| `m101-pinwheel` | `real` | `[900000, 120000, -1100000]` | `245000` | `27904` |
| `m81-bodes` | `real` | `[950000, 150000, -1200000]` | `245000` | `27905` |
| `m82-cigar` | `real` | `[980000, 180000, -1250000]` | `245000` | `27906` |
| `whirlpool-m51` (NGC 5195 `[+27500,+1200,-6500]`) | `real` | `[1180000, 290000, -1620000]` | `235000` | `27837–27843` |
| `messier-87` (`m87-star` at `[0,0,0]`) | `real` | `[-1400000, -350000, -2400000]` | `240000` | `27848–27850` |
| `hoags-object` | `real` | `[1950000, 480000, -2950000]` | `235000` | `27876–27878` |
| `the-fractured-galaxy` | `imaginary` | `[-640000, 190000, -520000]` | `230000` | `27885–27887` |
| `laniakea-supercluster` | `real` | `[32000, 12000, -52000]` | `180000` | `27123` |
| `great-attractor` | `real` | `[46000, 14500, -64000]` | `120000` | `28173` |
| `bootes-void` | `real` | `[-48000, -8000, -76000]` | `180000` | `27129` |
| `ton-618` | `real` | `[58000, 16000, 62000]` | `160000` | `27137` |
| `gn-z11` | `real` | `[-82000, 22000, -68000]` | `180000` | `27156` |
| `bullet-cluster` | `real` | `[68000, -14000, 42000]` | `180000` | `27163` |
| `mirror-cosmos-window` | `imaginary` | `[26000, 5200, -26000]` | `16000` | `27202` |
| `emerald-brane-bubble` | `imaginary` | `[-34000, 9500, 38000]` | `140000` | `27217` |
| `chronos-lattice-universe` | `imaginary` | `[44000, -11000, -36000]` | `140000` | `27225` |
| `amber-singularity-vault` | `imaginary` | `[-22000, -6400, -28000]` | `18000` | `27236` |
| `harmonic-void-ocean` | `imaginary` | `[26000, 14000, 48000]` | `22000` | `27246` |
| `multiverse-nexus-arch` | `imaginary` | `[-16200, 2200, -12800]` | `14000` | `27257` |

---

## 2. Minimap & Radar / Navigation HUD (`28305–29027`)

In `src/ui/Sidebar.ts`, only a basic single-scale minimap exists. The legacy `#abyssal-nav-map` in `abyssal-module-navigation-enhancements` (`28513–28860`) implements a **4-scale + Local Zoom Radar**:

- **Canvas & DOM** (`28516–28523`):
  - `<canvas id="abyssal-nav-map" width="276" height="190" style="width:100%; height:190px; ...">`
  - Scale selector buttons: `LOCAL`, `STARS` (default active), `GALAXY`, `COSMOS` (`28516–28521`)
  - Toggle button `#nav-btn-zoommap`: `ZOOM MAP` / `LOCAL VIEW` (`mapZoomed`, `zoomRadius = 5000`, clamped `[600, 25000]` via mouse wheel at `28681–28686`).
- **Node Lists** (`28351–28405`):
  - `STAR_NODES` (19 nodes, `28351–28371`)
  - `GALAXY_NODES` (16 nodes, `28373–28390`)
  - `COSMOS_NODES` (12 nodes, `28392–28405`)
  - `COSMOS_LABEL_HINTS` (`28748–28754`): manual label offsets `{ dx, dy, align }` to avoid overlaps.
- **Projection Math (`projectCoord(wx, wz, scaleMode)`, `28689–28705`)**:
  - `STARS`: centered on Sol `(4200, 2600)` at `(w * 0.46, h * 0.50)`. If `d < 80`, returns center; else `rMap = Math.min(88, Math.log10(d / 1100 + 1) * 74)`, `ang = Math.atan2(dz, dx)`.
  - `GALAXY`: linear around Milky Way core `(24000, -18000)`: `px = w * 0.52 + (wx - 24000) * 0.0018`, `py = h * 0.50 + (wz + 18000) * 0.0018`.
  - `COSMOS`: centered on Milky Way `(24000, -18000)` at `(w * 0.50, h * 0.54)`. If `d < 1000`, returns center; else `rMap = Math.log10(d / 45000 + 1) * 41`.
  - `LOCAL` (`28722–28737`): anchors on `selectedDestId` if within `5000` units of camera, else `camC`; includes non-galaxy objects within `320` units; `px = w * 0.5 + dx * 0.34, py = h * 0.5 + dz * 0.34`.
  - `mapZoomed` (`28709–28721`): `R = zoomRadius`, `maxPx = Math.min(w, h) * 0.42`, `pxR = maxPx * Math.sqrt(r / R)`.
- **Rendering (`drawNavMap()`, `28756–28860`)**:
  - Concentric radar rings at radii `[24, 54, 84]` (`rgba(77, 232, 224, 0.13)`, `28769–28771`).
  - Marker colors: Stars `#ffd478`, Moons `#93c5fd`, default `#4de8e0` (or node's `.color` in `STAR/GALAXY/COSMOS`). Selected node drawn last with `#4de8e0` outer ring (`r = 10` zoomed, `7.5` normal).
  - Dashed route line (`setLineDash([3, 3])`, `rgba(77, 232, 224, 0.45)`) from camera marker `cp` to `selPt` (`28803–28813`).
  - Camera marker: in `mapZoomed`, draws heading arrow + translucent FOV cone (`arc(0, 0, 56, -0.42, 0.42)`, `rgba(77, 232, 224, 0.08)`, `28814–28838`); otherwise `3.2px` `#4de8e0` dot (`28840`).
  - Hover tooltip box (`28842–28859`) showing `label` + `formatDist(dist)` (`u`, `ku`, `Mu`).
- **Click / Double-Click / Hover Handlers (`28658–28686`)**:
  - `click`: hit radius `mapZoomed ? 28 : 18` → `ui.selectObject(best.id)`.
  - `dblclick`: hit radius `mapZoomed ? 28 : 18` → `ui.selectObject(best.id); warpTo(best.id)`.
  - `mousemove`: hit radius `mapZoomed ? 22 : 14` → sets `hoveredMapPt`, cursor `'pointer'` vs `'crosshair'`.

---

## 3. All Missing Realms, Objects & Shaders

### 3.1 Deep-Space Sky, Hipparcos Stars, Constellations & Galaxy Proxies (`23776–24537`)

Note: `src/universes/solarBackdrop.ts` only implements a subset for SolarSystem. In legacy, `installDeepSpace` is **global** (follows `camera.position` via `skyGroup.position.copy(camera.position)` at `24476`):
1. **Sky Dome** (`23808–23847`): `SphereGeometry(95000, 32, 24)`, `BackSide`, `renderOrder = -10`, `uColorZenith: 0x02040a`, `uColorHorizon: 0x051020`, `uColorBand: 0x0d2136`, `uColorWarm: 0x1b1528`.
2. **Hipparcos + Blackbody Starfield** (`23850–23971`): `5,044` Hipparcos J2000 stars from `#abyssal-hipparcos-stars` (`r = 53200 + (i % 17) * 140`) + `8,500+` galactic-band fill stars (`r = 56000..84000`, `starCount = Math.max(14000, hipCount + 8500)`). Custom `ShaderMaterial` (`23938–23968`) with diffraction spikes (`spikeX`, `spikeY`) and twinkle (`uTime`).
3. **5-Octave FBM Volumetric Skybox Nebulae & Dark Dust Clouds** (`23973–24046`): 5 `nebulaClusters` (`[19800, 6600, -52800]`, `[-35200, 12100, -39600]`, `[31900, -9900, 37400]`, plus 2 dark dust clusters at `[-17600, 2200, -46200]` and `[26400, -4400, 30800]`), `2–3` layers each.
4. **Stardroid Celestial Grid & 88 IAU Constellations** (`24049–24301`):
   - `gridGroup` (`meridians` every 30° RA, `parallels` at ±60°, ±30°, 0°, `0x1fa8b8`, opacity `0.05`)
   - `eclipticGroup` (`23.44°` tilted `LineLoop`, `0xe8b95a`, opacity `0.12`)
   - `constellationsGroup` (88 IAU constellations from `#abyssal-data-base`, `0x7dd3fc` lines + `195`-size `PointsMaterial` vertices)
   - `bordersGroup` (IAU boundaries from `#abyssal-constellation-borders`, `0x38bdf8`, opacity `0.14`)
   - `labelsGroup` (canvas sprite labels `scale.set(6200, 1550, 1)` at `constellationCenters`)
   - `namedStarsGroup` (catalog named stars `ShaderMaterial` at `24234–24256` + bright star labels for `mag <= 1.85`, `scale.set(4200, 780, 1)`)
   - Distance-based LOD in `update()` (`24507–24514`): `namedStars < 150000`, `constellations < 120000`, `labels < 90000`, `ecliptic < 180000`.
5. **Far-Field Extragalactic Sky Proxies** (`24384–24445`, `24480–24497`):
   - `registerGalaxyProxy` places `PlaneGeometry(1, 1)` billboards on `proxyShellRadius = 62000` with `uKind` (`0=spiral, 1=elliptical, 2=irregular, 3=interacting, 4=ring`), `uAspect`, `uTilt`, `uOpacity`.
   - In `update()`, hidden when `dist < p.handoffNear`; otherwise `apparentSize = clamp((p.radius * 2.4 / dist) * proxyShellRadius, 1500, 26000)` and `uOpacity = 0.88 * smoothstep(dist, handoffNear, handoffFar) * (galaxyImaginaryMode ? 0.72 : 1.0)`.

### 3.2 Galaxies Deep-Dive & Scientific Objects Pack (`27576–28066`)

`src/universes/Galaxies.ts` currently compresses galaxies 400:1 into `[-330..330]` and omits the live `registerCoreFade` / `galaxyImaginaryMode` overlay / `registerGalaxyProxy` handoff:
- **True Legacy Radii & Counts** (`27710–27961`):
  - `Milky Way`: `count: 16000, radius: 42000, thickness: 2800, dustCount: 1600`, `mwFade` smoothstep `(43500, 54000)` (or `max(0.55, smoothstep(12000, 54000))` when selected) (`27713–27730`)
  - `Orion Spur`: `count: 1600, radius: 9500, thickness: 1100`, `orFade` smoothstep `(7500, 14500)` (`27736–27750`)
  - `LMC`: `count: 9000, radius: 12000, thickness: 2200` + `tarantula-nebula` (`SphereGeometry(520)` + `SphereGeometry(180)`) (`27757–27764`)
  - `SMC`: `count: 6500, radius: 7500, thickness: 1800` (`27769–27772`)
  - `Andromeda (M31)`: `count: 20000, radius: 48000, thickness: 3600, dustCount: 2200` + `m31CoreGroup` (`SphereGeometry(1400)`) + `M32` (`radius: 3200`) + `M110` (`radius: 4400`) (`27778–27787`)
  - `Triangulum (M33)`: `count: 13000, radius: 22000, thickness: 1400, dustCount: 600` + `NGC 604` (`SphereGeometry(580)` + `SphereGeometry(220)`) (`27793–27800`)
  - `Centaurus A`: `count: 12000, radius: 28000, thickness: 20000` + warped dust belt (`2400` pts, `size: 1150`) + twin `CylinderGeometry(1200, 36, 26000, 20, 1, true)` jets (`27806–27821`)
  - `Sombrero (M104)`: `count: 16000, radius: 30000, thickness: 950` + equatorial dust ring (`3200` pts, `r = 20500..30700`, `size: 960`) (`27827–27834`)
  - `Whirlpool (M51)`: `count: 16000, radius: 28000, thickness: 1800, dustCount: 1800` + `NGC 5195` (`radius: 7500`) (`27840–27845`)
  - `Messier 87`: `count: 15000, radius: 38000, thickness: 28000` + `innerJetGeo` (`CylinderGeometry(28, 3.5, 258)`) + `jetConeGeo` (`CylinderGeometry(1600, 28, 32000)` with `jetShaderMat` at `27858–27862`) + `450` jet knot points (`size: 420`) + `m87Rig` (`createBlackHoleRig`, `ehRadius: 22, diskInner: 28, diskOuter: 96`) (`27851–27873`)
  - `Hoag's Object`: `count: 12000, radius: 34000, thickness: 2200` (`27879–27882`)
  - `The Fractured Galaxy`: `count: 14000, radius: 34000, thickness: 2800` (`27888–27891`)
  - `Scientific Objects Pack` (`27896–27961`): 5 nebulae (`orion`, `eagle`, `crab`, `ring`, `helix`, `2400` pts each), 2 clusters (`pleiades` `r=4500`, `omega-centauri` `r=9000`), 3 galaxies (`m101`, `m81`, `m82`, `r=28000`).
- **Galaxy Imaginary See-Through Overlay** (`27990–28056`):
  - When `galaxyImaginaryMode` is active and `d < r * 6.5`, builds `_galImagOverlay` with wireframe sphere (`r * 1.18`, `0x8b5cf6`), hemisphere core cut (`r * 0.20`, `0xfff4d6`), 4 concentric `LineLoop` rings (`0.25, 0.5, 0.75, 1.0`), 6 radial spokes, and `'Imaginary view'` sprite + fixed `#galaxy-imaginary-label` banner.

### 3.3 Cosmic Expansion (`26747–27059`) vs `src/universes/AbyssalGarden.ts`

Note: `src/universes/AbyssalGarden.ts` is a custom consolidation of Nacre's `Myr` + `The Lantern Reef`. The exact legacy `installCosmicExpansion` (`26747–27059`) builds 4 distinct sectors:
1. **The Lantern Reef** (`26777–26839`, `[30400, 2600, -24200]`): 5 `ConeGeometry(18, 120, 12, 1, true)` gas pillars (`0x8b6cff` / `0x1fa8b8`), 5 `Kindling 1..5` protostars (`radius: 3 + i * 0.4`), `1200`-point nursery cluster (`r <= 160`, `size: 1.8`, `0x4de8e0`).
2. **The Pendulum Court** (`26842–26953`, `[-31600, 2800, 16400]`): Hierarchical triple (`Court Primary` `r=5`, `Court Companion` `r=3.5` orbiting `a=18, period=30`; `Court Tertiary` `r=4` at `r=75, period=220`) + `The Long Witness` gas giant (`a=140, period=620, radius=3.2`).
3. **The Last Aperture** (`26956–26995`, `[29500, 3600, -21200]`): 3 `TorusGeometry(70 - i * 16, 1.6, 10, 96)` rings, `240` instanced `BoxGeometry(1, 1, 6)` spokes, central black `SphereGeometry(12, 32, 24)`.
4. **The Borrowed Star** (`26998–27050`, `[-26400, 2400, 20600]`): Foreground star `r=3` + `PlaneGeometry(90, 90)` Einstein-ring shader (`27020–27027`, `ein.position.z = -30`, `ein.lookAt(camera.position)`).

### 3.4 Wormhole Tunnel Traversal (`27285–27571`)

- `createWormhole` (`27307–27360`): `PlaneGeometry(70, 70)` swirl shader (`27310–27315`), `TorusGeometry(34, 1.6, 12, 96)`, `180` particle points (`size: 1.6`). Trigger radius `42` units (`27343`).
- **3D Einstein-Rosen Throat Tunnel** (`27375–27394`, `27450–27531`):
  - `CylinderGeometry(18, 18, 220, 48, 24, true)` rotated `Math.PI * 0.5` on X, `BackSide`, `AdditiveBlending`, `tunnelMat` shader (`27377–27388`).
  - `startTraversal(fromId)`: `2400ms` animation (`t < 0.34` dives into entry throat with `fov + ease * 36`; at `t >= 0.34` rebases to exit wormhole `[toW.canonical]`, emerges from `(0, 2, -26)` to `(0, 14, 42)`). Triggered by `KeyE` (`27533–27541`) or clicking `#wormhole-prompt` (`27372`).

---

## 4. All Interactive Controls, Camera Modes & UI Panels

### 4.1 Free-Flight, Pointer Lock, Keyboard & Touch (`23041–23633`)

- **Pointer Lock & Drag Look** (`23226–23265`):
  - `click` on canvas requests pointer lock (`23226–23228`).
  - `mousemove` when pointer-locked: `targetYaw -= e.movementX * 0.0022`, `targetPitch = clamp(targetPitch - e.movementY * 0.0022, -PI*0.48, PI*0.48)` (`23234–23237`).
  - `mousemove` when dragging (`mousedown` button 0): `0.0032` sensitivity (`23238–23244`).
  - `camera.quaternion.slerp(lookQuat, 1 - Math.exp(-14 * dt))` (`23587`).
- **WASD / Vertical / Boost / Adaptive Target Cruise** (`23589–23630`):
  - `W/ArrowUp`, `S/ArrowDown`, `D/ArrowRight`, `A/ArrowLeft`, `Space` (+Y), `C/ControlLeft/ControlRight` (-Y).
  - `Shift`: `speedMul = 3.4` (`BOOST_MULTIPLIER`).
  - Fast Boost (`KeyB` or HUD `btn-fast-boost` + slider `4x–10x`, `23290–23294`, `23431–23450`) & Target Boost Lock (`KeyT`, `23273–23284`):
    - When `thrustForward` is held with `fastBoostEnabled || boostTargetId`, multiplies `speedMul *= fastBoostMul` and applies adaptive cruise (`Math.min(MAX_MOVE_SPEED, dTarget * 0.42)`) with auto-braking near `stopDist = Math.max(12, (viewDistance || 30) * 1.4)` (`23607–23625`).
  - `velocity.lerp(targetVel, 1 - Math.exp(-6.5 * dt))`.
- **Keyboard Shortcuts**:
  - `Esc`: unlock boost target + exit pointer lock (`23269–23272`) + cancel warp/orbit/cinema (`28507`).
  - `T`: lock/unlock boost target under center crosshair (`23273–23284`).
  - `G`: `navigation.alignTo(boostTargetId || selectedObjectId)` (`23285`).
  - `H`: toggle `#abyssal-overlay` opacity (`23286–23289`).
  - `B`: toggle `fastBoostEnabled` (`23290–23294`).
  - `E`: enter nearby wormhole (`27533–27541`).
- **Wheel** (`23297–23306`):
  - If orbiting (`navigation.adjustOrbitRadius`), zooms orbit radius (`* 1.18` / `* 0.85`).
  - Else if `Ctrl`/`Alt` held (`navigation.dollyTarget`), dollies toward selected target (`* 1.25` / `* 0.78`).
  - Else adjusts `moveSpeed` (`* 1.2` / `* 0.83`).
- **Mobile Touch** (`23308–23374`): touch-drag look (`0.004` sens), `#mobile-touch-pad` buttons (`forward`, `backward`, `left`, `right`, `up`, `down`, `fast`, `spd-up`, `spd-down`, `select`), `#mobile-panel-tabs` (`NAV` / `INFO`).

### 4.2 Camera Modes, Arrival Framing & Waypoint (`23081–23223`, `28419–29007`)

- **Sunlit Arrival Pose (`computeArrivalPose`, `23081–23116`)**:
  - For planets/moons/dwarfs without `customOffset`: computes vector from body to sector star `(sec.canonical - canon)`, rotates by `0.22 rad` (~12.5°) with `y = 0.24` so the camera arrives on the illuminated crescent face at `viewDist = Math.max(4, customDist || entry.viewDistance || 14)`.
- **Warp Drive (`warpTo`, `28431–28460`, `28929–28986`)**:
  - `prep` phase (`0.52s`): FOV kicks `+8°`, `320` star-streak lines + `320` sparks fade in (`camera.add(streakLines)`, `camera.add(sparkPts)` at `28310–28323`).
  - `transit` phase (`1.3s` if `<500u`, `1.8s` if `<25000u`, `2.3s` if farther): cubic ease-in-out in canonical coords, FOV peaks `+20°` (`sin(p * PI)`), rebases floating origin mid-flight and on arrival.
- **Cinema Sweep (`28966`, `28988–28997`)**: if `cinemaEnabled` (`#nav-btn-cinema`) and no `customOffset`, sweeps `3.4s` around arrived target (`baseAngle + sin(timer * 0.72) * 0.22`).
- **Orbit Mode (`startOrbit`, `28462–28470`, `28999–29007`)**: orbits `orbitState.angle += dt * 0.28` at `radius`, `height = radius * 0.28`.
- **View From Sol (`viewFromSol`, `23195–23221`)**: rebases to `(4200, 120, 2600)`, `camera.position.set(0, 8, 46)`, enables `constellations`/`labels`/`namedStars` toggles if applicable, and aims at `entry.ra`/`entry.dec`.
- **3D Screen-Space Waypoint (`#abyssal-waypoint`, `28888–28928`)**: projects `(boostTargetId || selectedDestId)` to screen space, clamps to viewport margins `(56px, 82px)`, rotates arrow `▲` when off-screen or shows `◇` when on-screen; hides when `dist <= Math.max(18, viewDistance * 1.5)`.

### 4.3 Object Selection, Crosshair & UI Panels

- **Center Crosshair Raycast (`updateHoverTarget`, `23691–23718`)**: runs every `0.08s`, raycasts `(0, 0)` against `visiblePickRoots`, updates `#abyssal-crosshair.target` and `#target-label`; double-click (`< 400ms`, `23249–23264`) selects hovered object.
- **Direct Click Raycast (`installCosmicAtlas`, `29239–29254`)**: on `pointerup` (drag `< 6px`, not pointer-locked), raycasts pointer NDC against visible registry objects and calls `ui.selectObject(found.id)`.
- **Top HUD (`213–239`)**: Sector label (`#hud-sector-label`), Cosmos Layer chips (`REAL` / `THEORY` / `IMAGINARY` at `#hud-layer-bar`), Galaxy View chips (`REAL` / `IMAGINARY` at `#hud-galaxy-view-bar`), Sim Clock (`DAY`, `RUNNING/PAUSED · Nx`).
- **Bottom Bar (`272–293`, `24330–24382`, `29393–29417`)**: `PAUSE`, speed presets (`0.1x, 1x, 10x, 50x, 200x, 1000x`), `FAST: OFF/ON` + `4x–10x` slider, flight mode + `SPD` `-/+`, sky toggles (`GRID`, `CONST`, `BORDERS`, `LABELS`, `ECLIPTIC`, `NAMED`), `X-RAY`, `GALAXY VIEW`, `AUDIO`, `QUAL`, `PERF`.
- **Left Panel (`#abyssal-left-panel`, `28513–28554`)**: Destination `<select>` grouped by 5 categories, 4-scale + `ZOOM MAP` radar canvas, Target/Distance/Mode readout, proximity hazard warning (`#nav-prox-warn`), `WARP TO`, `ORBIT`, `+ ZOOM IN`, `- ZOOM OUT`, `ALIGN`, `◀ BACK` (24-entry `navHistory`), `SUN / EARTH`, `NACRE`, `CINEMA: ON/OFF`, `CANCEL`, Guided Tour (`Real Cosmos`, `Relativistic & Theoretical`, `Imaginary & Nacre`).
- **Right Panel (`#abyssal-right-panel`, `installCosmicAtlas`, `29032–29269`)**: `Catalogue` / `Discovery Log` tabs (`#atlas-disc-count`), search input (`120ms` debounce), `Habitable only` checkbox, 16 category filter pills (`29040`), object cards with layer badges & `★`/`○` discovery star, Inspector with credibility badge, `REAL:` physical summary, `RA/Dec/Mag/Spec/Const`, `UNIVERSE XYZ`, facts, inferred NASA/EHT source link, multi-view preset buttons (`entry.views`), and `FOCUS` / `WARP` / `ORBIT` / `VIEW FROM SOL` / `INSPIRAL` actions.
- **Atmosphere Polish (`installAtmospherePolish`, `29274–29474`)**: 8 star flare sprites (`45 < d < 8000`), pulsing selection reticle (`RingGeometry(1.36, 1.385, 64)`), Web Audio ambient drone + selection/warp chimes, 3 quality presets (`high`, `balanced`, `performance` with auto-drop if `< 30 FPS` for `3s`), and `#abyssal-perf-hud` overlay.
