# Full Feature Audit — Remaining Unported Legacy Features

Inventory of every feature in `_reference/legacy-30k.html` **not yet ported**
into `src/`, located via `_reference/migration-map.md` function/shader/handler
indexes plus targeted `grep` and small line-range reads only.
**No `src/` files were edited for this audit.**

- Source: `_reference/legacy-30k.html` — 1,185,747 bytes, 29,477 lines,
  SHA-256 `44DC5200167CCFBC728BD4A961D79E687D45201EFF259DA9990050333D0B3069`
- Status legend: **PORTED** = in `src/` today · **PARTIAL** = subset ported ·
  **NOT PORTED** = absent from `src/`
- Note: migration-map ranges for some one-line-scanner functions show
  `start = end`; where a targeted read established the true span it is used
  below and marked † (createPlanet 24966–25082, addOrbitingBody 25352–25391,
  createBinaryPair 25393–25416, flyTo 23120–23143 inferred from neighbours).

Module inventory (migration-map Overview):

| Lines | Block | Status |
|---|---|---|
| 9–189 | `<style>` CSS | NOT PORTED (only `#frame-toggle` + canvas styles in `index.html`) |
| 192–199 | importmap (three 0.170.0) | n/a (npm three used instead) |
| 201–325 | `<body>` HUD HTML | NOT PORTED (except our `#frame-toggle` button) |
| 330–22647 | data-base JSON (501 objects) | PARTIAL (Solar System subset reflected in `astronomy-facts.json`) |
| 22648–22649 | Hipparcos stars JSON (5,044 stars) | NOT PORTED (procedural fill only) |
| 22649–22650 | constellation borders JSON | NOT PORTED |
| 22653–23771 | core module (renderer/camera/time/input/UI/layers) | PARTIAL (see §2–§4) |
| 23776–24537 | deep-space backdrop | PARTIAL (§1.1) |
| 24542–25094 | planet factory | PORTED (solar presets/subset) |
| 25099–25778 | star systems | PARTIAL — Solar System only (25428–25519); §1.2 NOT PORTED |
| 25783–25994 | minor bodies | NOT PORTED (§1.3) |
| 25999–26742 | exotic objects | NOT PORTED (§1.4) |
| 26747–27059 | cosmic expansion | NOT PORTED (§1.5) |
| 27061–27280 | multiverse pack | NOT PORTED (§1.6) |
| 27285–27571 | wormhole easter eggs | NOT PORTED (§1.7) |
| 27576–28066 | galaxies | NOT PORTED (§1.8) |
| 28071–28304 | expanded catalog | NOT PORTED (§1.9) |
| 28305–29027 | navigation enhancements | NOT PORTED (§2, §3, §4) |
| 29032–29269 | cosmic atlas (catalog/inspector UI) | NOT PORTED (§4) |
| 29274–29474 | atmosphere polish (flares/audio/perf) | NOT PORTED (§4) |

---

## 1. All Other Universes / Realms / Galaxies

### 1.0 Sector/layer transition infrastructure (core module) — NOT PORTED

| Feature | Builder/handler | Lines |
|---|---|---|
| Layer system (real / theoretical / imaginary) | `isLayerActive` 22831–22833; `setLayer` 22834–22853; `updateLayerUI` 22976–22980; chip clicks 22982 | 22831–22853, 22976–22982 |
| Sector attach/sync + visibility culling | `attachSector` 22857–22872 (next fn at 22873); `syncSector` 22873–22897; `syncAllSectors` 22898–22900; called in `animate` 23746 | 22857–22900 |
| Floating-origin rebasing | `getCameraCanonicalPos` 22901; `findRootSector` 22907–22914; `getObjectCanonicalPos` 22915; `rebaseTo` 22941–22952; `rebaseToCamera` 22953–22955; `getClosestSectorDistance` 22956–22973 | 22901–22973 |
| Hydration deferral | `queueHydration` 22854–22856; queue drained 1/frame in `animate` 23731–23735 | 22854–22856, 23731–23735 |
| Galaxy proxy ↔ deep-dive handoff | `registerGalaxyProxy` 24431–24445; deep-space `update` 24474–24528 (proxy fade by `handoffNear/handoffFar` per registration, e.g. Milky Way 27716, M31 27787) | 24431–24528 |
| Deep-dive core fade | `registerCoreFade` 27707 (galaxies module) | 27707 |

There is **no realm named “Abyssal Garden”** in the monolith (grep: 0 hits;
nearest matches are the Nacre garden world Myr, line 25744, in §1.2).

### 1.1 Deep-space backdrop module (`installDeepSpace`, 23777–24534) — PARTIAL

| Feature | Lines | Shaders | Status |
|---|---|---|---|
| Dust-band dome | 23807–23847 | dome vertex/fragment 23819–23842 | PORTED |
| Blackbody starfield (Hipparcos subset + procedural fill) | 23849–23971; Hipparcos parse 23865–23892 | star vertex/fragment 23941–23967 | PARTIAL (procedural fill ported; 5,044-star catalog subset not) |
| FBM nebula billboards (5 clusters, dark variants) | 23973–24046 | nebula vertex 23974, fragment 23975–24008 | PORTED |
| Celestial grid (gridGroup) | from 24048 (`skyGridRoot` 24049) | — | NOT PORTED |
| Named-star points + labels | `makeNamedStarLabelSprite` 24185–24201; named-star Points shader site 24234 | vertex/fragment 24237–24255 | NOT PORTED |
| Constellation asterisms + labels | `raDecToVec` 24102–24106; `makeConstellationLabelSprite` 24261–24277 | — | NOT PORTED |
| Constellation borders (IAU) | borders JSON 22649–22650; `bordersGroup` toggle 24316 | — | NOT PORTED |
| Sky toggle cluster (grid/const/borders/labels/ecliptic/named) | 24303–24382 (see §3) | — | NOT PORTED |
| Far-field galaxy proxies (shell r=62000) | 24384–24528; `createGalaxyProxyMaterial` 24389–24427 | proxy vertex 24398, fragment 24399–24427 | NOT PORTED |

### 1.2 Other star systems (`installStarSystems` §2–§3, 25521–25772) — NOT PORTED

Builders: `createStar` 25175–25350 (shaders: core 25201–25249, corona
25263–25292), `createBinaryPair` 25393–25416†, `registerSectorGroup`
25153–25171, `addOrbitingBody` 25352–25391†. Solar System itself
(25428–25519) is PORTED; everything after line 25520 is not:

| System / sector | Lines | Notes |
|---|---|---|
| §2 header “REAL NEARBY BINARY, MULTI-SUN & EXOPLANET SYSTEMS” | 25521–25523 | — |
| Alpha Centauri | 25524–25538 (sector 25526) | binary pair + Proxima (25533) |
| Sirius binary | 25539–25547 | white-dwarf companion |
| Albireo contrast binary | 25548–25556 | — |
| TRAPPIST-1 (7 resonant planets) | 25557–25572 | — |
| 55 Cancri | 25573–25586 | — |
| HD 189733 | 25587–25592 | cobalt hot Jupiter |
| 51 Pegasi | 25593–25598 | — |
| HR 8799 (4 imaged giants) | 25599–25611 | — |
| Kepler-16 binary | 25612–25621 | circumbinary planet |
| Kepler-47 multi-planet binary | 25622–25637 | — |
| Kepler-186 | 25638–25640 | — |
| Earth-twin habitable-zone systems (Phase 4) | 25642–25675 (`etSystems` 25645–25665, loop sector 25667) | Kepler-442 etc. |
| HL Tauri protoplanetary | 25676–25699 | HL disk shader 25680–25689 |
| Betelgeuse / Rigel / WR 124 + M1-67 | 25700 / 25706 / 25710–25726 | supergiant starStyles |
| §3 “IMAGINARY / FICTIONAL PRESERVED SYSTEMS” | 25727–25729 | layer switch to imaginary |
| Nacre System (imaginary) | 25730–25752 | incl. garden world Myr 25744 |
| Vesper’s Lantern | 25753–25758 | — |
| Twinwake binary | 25759–25772 | module `update/dispose` 25772–25773 |

### 1.3 Minor bodies (`installMinorBodies`, 25784–25991) — NOT PORTED

| Feature | Lines |
|---|---|
| Rock geometry factory `createRockGeometry` | 25796–25806 |
| Asteroid belt builder `buildAsteroidBelt` + `updateAsteroidBelt` | 25812–25832†, 25833–25844 |
| Jupiter Trojans `updateTrojans` | 25897–25906 |
| Belt/trojan/comet bodies (creation block, 25 sites) | 25786–25942 (creation span per map C2) |
| Module update/dispose | 25951–25989 |

### 1.4 Exotic objects (`installExoticObjects`, 26000–26739) — NOT PORTED

Helpers: `makeSector` 26010–26021, `createBlackHoleRig` 26024–26029,
`updateDysonSwarm` 26444–26452, `triggerBinaryInspiral`/`resetBinaryInspiral`
26486–26487, `updateGlassCathedral` 26545–26554. Shaders (map §B):
gravitational lens 26040–26062, accretion disk 26075–26088, Morris-Thorne
tunnel 26312–26313, Einstein ring 26375–26393, outer glow 26477–26478,
prism 26517–26537, corona variant 26571–26583.

| Section | Sector (creation line) | Lines |
|---|---|---|
| A. Real compact remnants, black holes & pulsar planets (26106–26108) | Sagittarius A* (26110, rig 26111) | 26109–26135 |
| | Cygnus X-1 (26136) | 26136–26169 |
| | PSR B1257+12 “Lich” (26170, light 26172) | 26170–26188 |
| | Crab Nebula & Pulsar (26189) | 26189–26206 |
| | SGR 1806-20 Magnetar (26207) | 26207–26226 |
| B. Theoretical relativistic phenomena (26227–26229) | Morris-Thorne wormhole (26231, mat 26232) | 26230–26296 |
| | Gargantua Kerr SMBH & blanets (26297, light 26300) | 26297–26306 |
| | The Seam wormhole (26307) | 26307–26336 |
| | Counter-Sink white hole (26337) | 26337–26358 |
| | The Cold Threshold TDE (26359) | 26359–26369 |
| | The Borrowed Star microlensing (26370) | 26370–26413 |
| C. Imaginary/fictional discoveries (26414–26416) | The Quiet Engine (26417, rig 26418) | 26417–26422 |
| | Bellwether Pulsar (26423) | 26423–26437 |
| | Choir of Needles / Dyson swarm (26438, light 26465) | 26438–26463 |
| | Hush rogue world (26463) | 26463–26470 |
| | The Binary Abyss (26471, inspiral 26486) | 26471–26510 |
| | The Glass Cathedral (26511) | 26511–26562 |
| | The Drowned Sun (26563) | 26563–26605 |
| | The Wandering Choir (26606, light 26607) | 26606–26618 |
| | The Pelagic Nursery (26619) | 26619–26631 |
| | The Impossible Orbit (26632) | 26632–26645 |
| | The Silent Observatory (26646, maxDist 120000) | 26646–26674 |
| | The Pendulum Court + Long Witness (26675, registry 26686) | 26675–26686 |
| Parallel-Earth variants (Phase 4) | Parallel Earths (26691); `peVariants` 26692–26704 | 26687–26739 |

### 1.5 Cosmic expansion (`installCosmicExpansion`, 26748–27056) — NOT PORTED

Imaginary sectors via `makeSector` 26759–26774 (default layer `imaginary`):
The Lantern Reef (banner 26776, sector 26778), The Pendulum Court (26841 /
26843), The Last Aperture (26955 / 26957), The Borrowed Star (26997 / 26999);
Einstein-ring shader vertex/fragment 27025–27026 in the same module range.

### 1.6 Multiverse pack (`installMultiversePack`, 27062–27277) — NOT PORTED

Helpers: `makeSectorGroup` 27071–27078, `makePointsCloud` 27080–27102,
`makeSoftJetMaterial` 27104–27111 (shader 27108–27111), `makeFresnelShell`
27189–27199 (shader 27193–27194). Sectors (creation lines): Laniakea
Supercluster 27123, Boötes Void 27129, TON 618 27137 (disk shader
27143–27145), GN-z11 27156, Bullet Cluster 27163, Vela Pulsar 27173,
Mirror Cosmos Aperture 27202 (shader 27208–27209), Emerald Brane Bubble
27217, Chronos Lattice 27225, Amber Singularity Vault 27236,
Harmonic Void Ocean 27246, Multiverse Nexus Arch 27257 (shader 27264–27266).

### 1.7 Wormhole easter eggs (`installWormholeEasterEggs`, 27286–27569) — NOT PORTED

`makeSector` 27296–27302 (layer `theoretical`), `createWormhole`
27307–27360 (shader 27313–27314, tunnel shader site 27377, fragment
27386–27387), proximity prompt `showPrompt` 27396–27400 / `setNear`
27402–27412, teleport `doTeleport` 27414–27430, traversal
`startTraversal` 27450–27531 with `travelStep` 27476–27529 (camera/fov
ramp lines 27488–27504 per grep), prompt click 27372, keydown 27533.

### 1.8 Galaxies (`installGalaxies`, 27577–28063) — NOT PORTED

Builder `buildStarCloud` 27591–27706† (morphologies: barred-spiral, spiral,
open-spiral, elliptical, irregular, sombrero, ring, interacting);
`registerCoreFade` 27707; core-glow shader 27683–27693; jet shader
27860–27861. Deep-dive clouds + proxy handoffs: Milky Way 27713 (proxy
27716), Orion Nebula cloud 27736, LMC 27757 (proxy 27764), SMC 27769 (proxy
27772), M31 27778 + companions M32/M110 27781–27782 (proxy 27787), M33 27793
(proxy 27800), Centaurus A 27806 (proxy 27821), Sombrero M104 27827 (proxy
27834), Whirlpool M51 27840 + NGC 5195 27842 (proxy 27845), M87 27851 (proxy
27873), Hoag's Object 27879 (proxy 27882), imaginary interacting pair 27888
(proxy 27891). “Scientific Objects Pack” subsection 27893–28047: nebulae/
clusters/galaxies entries from `sciEntries` 27896 (e.g. Orion M42 27897,
Eagle M16 27898), globulars + staged galaxies 27945–27961 (incl. GN-z11
proxy 27961) — all reconciled against the 501-object data base (§1.10).

### 1.9 Expanded catalog (`installExpandedCatalog`, 28072–28302) — NOT PORTED

`makeSector` 28078–28083, `bindOrRegister` 28084, `makeVoyager` 28111–28118,
`addTheoryGlowShell` 28201–28204 (shader 28212–28213 in its range). Sectors:
Solar System Missions & TNOs at the solar canon 28090 (Voyagers, Haumea
28122), WASP-121 28144, PDS 70 28152, Carina Nebula 28160, Great Attractor
28173, Alcubierre Warp Bubble 28184 (shader 28188–28189), Cosmic String
28195, Thorne–Żytkow Object 28207, Kugelblitz 28220, Matrioshka Brain 28231,
Primordial Black Hole 28247, Strange Quark Star 28255, Gravastar 28266.

### 1.10 Data-only content (no builders ported)

| Content | Lines |
|---|---|
| Data-base JSON, 501 objects across all categories/realms (galaxies, nebulae, clusters, exoplanets, theoretical, imaginary) | 330–22647 |
| Hipparcos catalog (5,044 stars, mag ≤ 6.0) | 22648–22649 |
| IAU constellation borders | 22649–22650 |

### 1.11 Atmosphere polish module (`installAtmospherePolish`, 29275–29471) — NOT PORTED

Lens-flare sprites/textures (`createFlareTexture` 29281–29287, creation block
29289–29407), selection reticle ring (29301–29302). Audio/perf aspects are in
§4.3/§3 respectively.

---

## 2. Camera & Movement Modes

Core input/navigation lives in the core module (22653–23771). Our
`cornerstone` equivalent today is orbit-only `camera-controls`
(`src/core/Navigation.ts`); **all modes below are NOT PORTED** except basic
orbit/dolly/pan supplied by that library.

| Feature | Handler / function | Lines |
|---|---|---|
| Camera controller object | “Navigation Controller” banner 23041; `syncEulerFromCamera` 23075–23079 | 23041–23079 |
| Arrival-pose solver | `computeArrivalPose` | 23081–23116 |
| Fly-to (animated flight) | `flyTo` 23120–23143† | 23120–23143 |
| Click-to-focus / close-up | `focusObject` | 23144–23166 |
| Cancel flight | `cancelFlight` | 23167–23174 |
| Move-speed get/set | `getMoveSpeed` 23175; `setMoveSpeed` 23176–23179; `isFlying` 23180 | 23175–23180 |
| Align-to-target (G key) | `alignTo` 23181–23194; button 28622 | 23181–23194 |
| View-from-Sun inspection | `viewFromSol` 23195–23221; atlas button 29208 | 23195–23221 |
| Pointer-lock engage/release | click 23226 (request 23227); `pointerlockchange` 23229; exit 23271 | 23226–23271 |
| Mouse look (pointer-locked) | `mousemove` 23233 | 23233–23245 |
| Drag steering | `mousedown` 23246, `pointerdown` 23249, `mouseup` 23265 | 23246–23265 |
| WASD + Space/C flight keys | `keydown` 23266 (`keyState[e.code]`), `keyup` 23296 | 23266–23296 |
| Wheel: cruise-speed adjust | `wheel` 23297 (see also Ctrl+Wheel zoom titles 28533–28534) | 23297–23308 |
| Touch look | `touchstart/touchmove/touchend` 23309 / 23315 / 23325 | 23309–23325 |
| Touch-pad directional buttons | `touchstart/touchend/touchcancel` 23332–23334; `runAct` 23336–23356; click fallback 23357–23358 | 23332–23358 |
| Mobile panel tabs | forEach 23361, click 23362 (toggles `mobile-tab-nav/info` on body) | 23361–23374 |
| Free-flight integrator | `updateCameraMovement(dt)` 23569–23633; called 23745 | 23569–23633 |
| Adaptive frustum (near/far by speed) | `updateAdaptiveFrustum` 23635–23661; called 23748 | 23635–23661 |
| Hover reticle target | `updateHoverTarget` 23691–23718 (see §4.2) | 23691–23718 |
| Nav-panel keyboard cancels | `onKeyDown` 28507 (WASD/Space/C/Escape cancel warp/orbit/cinema) | 28507–28508 |
| Warp-to destination | `warpTo` 28431–28460; `getDestinationCanonical` 28407–28411; `cancelAllAuto` 28419–28423 | 28407–28460 |
| Orbit-follow mode | `startOrbit` 28462–28470 | 28462–28470 |
| Return shortcuts | `returnToSol` 28472, `returnToEarth` 28473, `returnToNacre` 28474 | 28472–28474 |
| Destination select → warp | select `change` 28582–28585 (after `populateDestSelect` 28562–28581) | 28562–28585 |
| Zoom in/out (dollyTarget) | buttons 28618 (×0.55) / 28620 (×1.8) | 28617–28620 |
| Back-history navigation | back button 28624–28628 (navHistory stack) | 28623–28628 |
| Cinema sweep / warp FX | cinema toggle 28634+; streak/spark warp update in module `update` 28883–29021 (fov kick 28933, 28950; cinema orbit 28993) | 28633–28652, 28883–29021 |
| Guided tour (route mode) | route-mode 28643; prev/next 28648–28652; `updateRouteUI` 28639–28642 | 28639–28652 |
| Wormhole traversal flight | `startTraversal` 27450–27531, `travelStep` 27476–27529 (fov/position ramp 27488–27520) | 27450–27531 |

Static key hints document the scheme in the left panel HTML (243–258;
W A S D thrust/strafe, SPACE/C ascend/descend, SHIFT boost, WHEEL cruise
speed, ESC release pointer lock — lines 251–257).

## 3. Simulation & Time Controls

| Feature | Lines | Notes |
|---|---|---|
| Time state + setters | `time` object 22728–22744 (`simDays 0`, `speed 1`, `paused false`; `setSpeed` 22732–22738 emits `time:speed`; `setPaused` 22739–22743 emits `time:paused`) | NOT PORTED (speed/pause state absent; `DAYS_PER_SECOND=1` constant only) |
| Sim-day accumulation | `animate` 23737–23742: `deltaDays = paused ? 0 : dt·DAYS_PER_REAL_SECOND(1.0, line 22704)·speed` | PARTIAL (rate ported, multipliers not) |
| Clock HUD | `updateClockUI` 23416–23425 (DAY counter 23417, status dot/state); refresh 23739–23743 | NOT PORTED |
| Pause/play button | HTML 273 (`btn-pause`); handler 23430 `time.setPaused(!time.paused)` | NOT PORTED |
| Speed multipliers 0.1×–1000× | HTML buttons 275–280 (`data-speed` 0.1/1/10/50/200/1000); handler 23458 `time.setSpeed(dataset.speed)` | NOT PORTED |
| Fast-boost (flight, ≠ time) | HTML 282–284 (FAST: OFF, slider 4–10×); toggle 23449; slider `input` 23450 (clamp 4–10); `updateFastBoostHUD` 23434–23448 | NOT PORTED |
| Flight cruise-speed +/− | HTML 289–291 (`btn-speed-down/up`, SPD readout); handlers 23453 (×0.4) / 23454 (×2.5) via `navigation.setMoveSpeed`; `updateFlightUI` 23426–23429 | NOT PORTED |
| Epoch/date step | **None found** — grep `epoch/dateStep/stepDays/advanceDays`: 0 hits; clock starts at DAY 0.00 (22729, 233) and only accumulates | — |
| Orbit-line visibility toggle | **None found** — orbit lines are created unconditionally per body (`addOrbitingBody` 25362–25363); no toggle handler exists | — |
| Sky toggles: GRID / CONST / BORDERS / LABELS / ECLIPTIC / NAMED | state+persist (`skyTogglesV2`) 24305–24312; `applySkyToggles` 24313–24320; `ctx.setSkyToggle` 24322–24329; button defs 24330–24337; click wiring 24345–24351 | NOT PORTED |
| X-RAY see-through toggle | button 24353–24366 (persisted `xrayMode`); `toggleXray/setXray/applyXrayMode` 23550–23552 + `applyXrayMode` fn 22781–22819 | NOT PORTED |
| Galaxy view REAL/IMAGINARY | top bar HTML 226–230; bottom button 24367–24381 (`galaxyImaginaryMode` persisted); `toggleGalaxyView` 23548 / `setGalaxyImaginaryMode` 23549; `updateGalaxyViewUI` 22988–22998, chip click 23000 | NOT PORTED |
| Layer REAL/THEORY/IMAGINARY | top bar HTML 219–224; chip click 22982 → `setLayer` 22834–22853; `updateLayerUI` 22976–22980 | NOT PORTED |
| Map scale LOCAL/STARS/GALAXY/COSMOS | injected buttons 28516–28521 (`data-scale`, STARS default active); handler 28599–28604 sets `mapScale` | NOT PORTED |
| Zoom-map toggle (LOCAL VIEW) | button 28522; handler 28606–28613 (`mapZoomed`) | NOT PORTED |
| Quality mode cycle + auto-perf | `QUALITY_MODES` 29333; `applyQualityPixelRatio` 29346–29350; `setQuality` 29351–29357; quality button 29399; `updatePerfHud` 29372–29391; perf toggle 29410 | NOT PORTED (our QualityProfile is static detect-only) |

## 4. Legacy UI / HUD & Object Selection

### 4.1 Static HUD (HTML 201–325, CSS 9–189) — NOT PORTED

| Region | HTML lines | CSS lines (map A2) |
|---|---|---|
| Canvas container | 202 | 36–41, 154–156 |
| Crosshair + target label + boost indicator | 203–205 | 126–139 |
| Waypoint tracker | 206 | 141–143 |
| Toast | 207 | 144–149 |
| Wormhole prompt + fade | 208–209 | 150–152 |
| Overlay frame | 211 | 43–54 |
| Top HUD: brand/sector label | 213–217 (`hud-sector-label` 216) | 56–60 |
| Cosmos Layers bar (REAL/THEORY/IMAGINARY) | 219–224 (`hud-layer-bar`) | 62–74 |
| Galaxy View bar (REAL/IMAGINARY) | 226–230 (`hud-galaxy-view-bar`) | 75–76 |
| Clock block (DAY, status dot/state) | 232–238 (`hud-sim-days` 233, `hud-status-dot` 235, `hud-clock-state` 236) | 78–82 |
| Left panel (navigation + key hints) | 243–258 (hints 251–257) | 86–103, 111–112 |
| Right panel (inspector placeholder) | 260–268 (`inspector-content` 265) | 86–97, 104–109 |
| Bottom time/flight bar | 272–293 (see §3) | 114–124 |
| Mobile panel tabs (NAV/INFO) | 297–300 | 157, 171–187 |
| Mobile touch pad (12 buttons) | 301–314 | 158–170, 186–187 |
| WebGL fallback card | 317–325 | 165–168 |
| Responsive/mobile CSS | — | 171–188 (`@media max-width:860px`, `body.mobile-tab-*` 182–183) |
| Root palette/type tokens | — | 10–26 (`:root`), reset 28, base 30–34 |

### 4.2 Picking, selection & inspector — NOT PORTED

| Feature | Lines |
|---|---|
| Event bus (`on/off/emit`) | 22710–22725 (`on` 22710–22714, `off` 22715–22718, `emit` 22719–22725) |
| Object registry (register/get/has/remove) | 22753–22778; ctx surface `registerObject/getObject/getObjects/selectObject/getHoveredTargetId/getBoostTargetId` 23540–23545 |
| Center-screen hover raycast | `centerRaycaster` decl. 23057; `rebuildPickRoots` 23678–23689 (+ `invalidatePickRoots` 23673); `updateHoverTarget` 23691–23718 (`setFromCamera` 23700, `intersectObjects` 23701); crosshair/target-label CSS 126–137; boost HUD `updateBoostHUD` 23720–23724 |
| Selection state + details | `selectObject` 23391–23398 (emits `object:selected`); `showDetails` 23399–23405 (writes `#inspector-content`); `notify` toast 23385–23390 |
| Canvas click-to-select (atlas) | `raycaster/pointer` decl. 29239; `isChainVisible` 29240; `onPointerDown` 29242; `onPointerUp` 29243–29253 (`intersectObjects` 29248); listener attach 29254 |
| Inspector detail view (rich) | `renderInspector` 29165–29219 (+ `inferSourceLink` 29174–29181); buttons: focus 29204, warp 29205, orbit 29206, view-from-Sol 29208, inspiral 29216, reset-binary 29217 |
| Catalog browsing | `renderCategories` 29089–29097 (chip click 29094); `matchesFilter` 29099–29110; `renderList` 29112–29135 (card click → `selectObject` 29132); `formatPhysicalSummary` 29137–29153; `formatSkyMeta` 29155–29163 |
| Search / habitable filter / discovery log tabs | search `input` 29228; habitable `change` 29233; All/Log tabs 29235–29236; `markDiscovered` 29221–29224 (logs selection on focus) |
| Navigation panel (dynamic, replaces left panel) | injected HTML 28513–28554 (destination select, scale buttons, zoom map canvas 28523, target/distance/mode readouts 28524–28528, proximity warn 28529, WARP/ORBIT/ZOOM/ALIGN/BACK/SOL/NACRE/CINEMA/CANCEL 28530–28541, inspiral 28542, guided tour 28543–28553); `populateDestSelect` 28562–28581; `object:selected` sync 28509 |
| Nav-map canvas interactions | `projectCoord` 28689–28705; `getCurrentMapPoints` 28707–28746; `drawNavMap` 28756–28860; `formatDist` 28862–28866; `updateNavUI` 28868–28878; click 28658, dblclick 28665, mousemove 28672, mouseleave 28680, wheel 28681 |
| Realm/destination switcher menus | layer chips (HTML 219–224, click 22982); galaxy-view chips (226–230, click 23000); destination `<select>` optgroups 28564–28579 (Solar System / Stars & Exoplanets / Relativistic & Remnants / Galaxies & Regions / Imaginary & Nacre); atlas category chips 29094 |

### 4.3 Audio synth (atmosphere-polish module) — NOT PORTED

| Feature | Lines |
|---|---|
| Engine init: 55 Hz sine + 82.41 Hz triangle → 180 Hz lowpass, 0.12 Hz LFO on filter (±70), gains 0.28/0.12 | `initAudio` 29308–29318 |
| Enable/disable (master gain 0.32 ramp, chime 440 Hz) | `setAudioEnabled` 29319–29324 |
| Chime synth (sine, freq ×1.25 exp. ramp) | `playChime` 29325–29330 |
| Triggers: selection 520 Hz/0.14 s | 29305 (`object:selected`) |
| Trigger: warp start 220 Hz/0.45 s | 29331 (`navigation:warpStart`) |
| AUDIO toggle button (injected, bottom panel) | click 29397; label state via `updatePolishUI` 29418–29422 |

### 4.4 Perf/quality HUD (same module) — NOT PORTED

`renderPerfHudText` 29360–29370, `updatePerfHud` 29372–29391 (auto-quality
downshift + toast), perf button 29410, reticle selection marker 29301–29302
(clicked-object ring), flare sprites 29281–29407 (creation block per map C2).
