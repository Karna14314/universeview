import * as THREE from 'three';
import { Engine } from './core/Engine';
import { Navigation } from './core/Navigation';
import { QualityProfile } from './core/QualityProfile';
import { PostProcessing } from './core/PostProcessing';
import { WorldManager } from './core/WorldManager';
import { HUD } from './ui/HUD';
import { SolarSystem } from './universes/SolarSystem';
import type { ReferenceFrame } from './universes/SolarSystem';
import { NearbyStarSystems } from './universes/NearbyStarSystems';
import { NacreSystem } from './universes/NacreSystem';
import { AbyssalGarden } from './universes/AbyssalGarden';
import { MinorBodies } from './universes/MinorBodies';
import { BlackHoles } from './universes/BlackHoles';
import { TheoreticalPhenomena } from './universes/TheoreticalPhenomena';
import { ImaginaryExotics } from './universes/ImaginaryExotics';
import { ImaginaryWorlds } from './universes/ImaginaryWorlds';
import { CosmicExpansion } from './universes/CosmicExpansion';
import { MultiversePack } from './universes/MultiversePack';
import { WormholeRealms } from './universes/WormholeRealms';
import { Galaxies } from './universes/Galaxies';
import { ExpandedCatalog } from './universes/ExpandedCatalog';

const canvas = document.getElementById('app');
if (!(canvas instanceof HTMLCanvasElement)) {
  throw new Error('Missing <canvas id="app"> in index.html');
}

const quality = QualityProfile.detect();
const engine = new Engine(canvas, quality, { clearColor: 0x02050c });

// Legacy initial camera (lines 22691–22693): position BEFORE creating
// Navigation (camera-controls captures camera state at construction).
engine.camera.position.set(14, 13, 46);
engine.camera.lookAt(0, 0, 0);
const nav = new Navigation(engine.camera, canvas);
nav.initStreaks(engine.scene, quality);
nav.setTarget(new THREE.Vector3(0, 0, 0), false);

// Legacy display path is a direct render (no composer — audit §4).
const post = new PostProcessing(engine.renderer, engine.scene, engine.camera);

const solarSystem = new SolarSystem();
let frameMode: ReferenceFrame = 'heliocentric';

const world = new WorldManager(engine.scene, quality, nav, canvas);
world.register(solarSystem);
world.register(new NearbyStarSystems());
world.register(new NacreSystem());
world.register(new AbyssalGarden());
world.register(new MinorBodies());
world.register(new BlackHoles());
world.register(new TheoreticalPhenomena());
world.register(new ImaginaryExotics());
world.register(new ImaginaryWorlds());
world.register(new CosmicExpansion());
world.register(new MultiversePack());
world.register(new WormholeRealms());
world.register(new Galaxies());
world.register(new ExpandedCatalog());
world.switchTo('solar-system');
void world.hydrateBackgroundData();

const hud = new HUD(world, nav, {
  onToggleFrame: () => {
    if (world.getActiveId() !== 'solar-system') return;
    frameMode = frameMode === 'heliocentric' ? 'galactic' : 'heliocentric';
    solarSystem.setReferenceFrame(frameMode);
  },
  isGalactic: () => frameMode === 'galactic',
  onRealmSwitch: (id) => {
    // SolarSystem.dispose() resets to heliocentric; keep the label honest.
    if (id !== 'solar-system') frameMode = 'heliocentric';
  },
});

// Debug handle for visual-parity screenshots / manual inspection.
(window as unknown as { __uv?: unknown }).__uv = { engine, nav, solarSystem, post, world, hud };

const clock = new THREE.Clock();

function animate(): void {
  const dt = clock.getDelta();
  world.update(dt);
  nav.update(dt);
  post.render();
  requestAnimationFrame(animate);
}
requestAnimationFrame(animate);

window.addEventListener(
  'pagehide',
  () => {
    hud.dispose();
    world.dispose();
    post.dispose();
    nav.dispose();
    engine.dispose();
  },
  { once: true },
);
