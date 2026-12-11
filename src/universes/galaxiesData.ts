import type { GalaxyMorphology } from '../utils/galaxyCloud';
import type { UniverseLayer, ViewPreset } from './types';
import {
  MILKY_WAY_CORE_CANON,
  SOL_ORIGIN,
  galaxyDistMlyToUnits,
  raDecDistToCanonical,
} from '../core/CosmicScale';

export interface GalaxyDef {
  id: string;
  name: string;
  type: string;
  category?: string;
  system: string;
  galaxy: string;
  desc: string;
  facts: string[];
  canon: [number, number, number];
  maxRenderDist: number;
  count: number;
  radius: number;
  thickness: number;
  morphology: GalaxyMorphology;
  arms?: number;
  barFrac?: number;
  coreColor: number;
  armColor: number;
  dustCount?: number;
  coreScale?: number;
  rot?: [number, number, number];
  viewDistance: number;
  viewOffset: [number, number, number];
  views?: ViewPreset[];
  physical?: { distanceLy?: number; distanceMly?: number; diameterLy?: number };
  proxy?: { kind: 'spiral' | 'elliptical' | 'irregular' | 'interacting' | 'ring'; aspect: number; tilt: number; handoffNear: number; handoffFar: number };
  seed: number;
  layer?: UniverseLayer;
}

export const GALAXIES: GalaxyDef[] = [
  {
    id: 'milky-way', name: 'Milky Way', type: 'Barred Spiral Galaxy (SBbc)', system: 'Local Group', galaxy: 'Milky Way',
    desc: 'Home barred spiral galaxy housing Solar System and Sagittarius A*.',
    facts: ['~105,000 ly diameter · SBbc barred spiral'],
    canon: MILKY_WAY_CORE_CANON, maxRenderDist: 230000, count: 16000, radius: 52500, thickness: 2800,
    morphology: 'barred-spiral', arms: 4, barFrac: 0.22, coreColor: 0xffe4a8, armColor: 0x4de8e0, dustCount: 1600,
    rot: [0.05, 0.25, -0.04], viewDistance: 72000, viewOffset: [0.35, 0.68, 0.64],
    views: [{ label: 'TOP-DOWN', offset: [0.1, 0.96, 0.25], dist: 64000 }, { label: 'EDGE-ON', offset: [0.95, 0.06, 0.3], dist: 56000 }, { label: 'ORION OBLIQUE', offset: [0.35, 0.68, 0.64], dist: 62000 }],
    physical: { diameterLy: 105000 },
    proxy: { kind: 'spiral', aspect: 0.45, tilt: 0.2, handoffNear: 120000, handoffFar: 200000 },
    seed: 27713,
  },
  {
    id: 'orion-spur', name: 'Orion Spur', type: 'Galactic Spiral-Arm Region', category: 'Regions', system: 'Milky Way', galaxy: 'Milky Way',
    desc: 'Minor spiral arm (~3,500 ly wide) housing the Solar System, Sirius, Alpha Centauri, and Orion.',
    facts: ['Part of the Milky Way Orion–Cygnus Spur'],
    canon: [SOL_ORIGIN[0] - 1000, SOL_ORIGIN[1], SOL_ORIGIN[2] - 700], maxRenderDist: 160000, count: 1600, radius: 9500, thickness: 1100,
    morphology: 'irregular', barFrac: 0.2, coreColor: 0x67e8f9, armColor: 0x3b82f6, coreScale: 0.08,
    viewDistance: 19500, viewOffset: [0.3, 0.62, 0.72], physical: { distanceLy: 0, diameterLy: 10000 }, seed: 27736,
  },
  {
    id: 'lmc', name: 'Large Magellanic Cloud', type: 'Barred Irregular Dwarf Galaxy (SB(s)m)', system: 'Local Group', galaxy: 'LMC',
    desc: 'Milky Way satellite with off-center bar and the Tarantula Nebula.',
    facts: ['163,000 ly · 32,200 ly dia'],
    canon: raDecDistToCanonical(80.894, -69.756, galaxyDistMlyToUnits(0.163)), maxRenderDist: 230000, count: 9000, radius: 12000, thickness: 2200,
    morphology: 'irregular', barFrac: 0.32, coreColor: 0xffebb8, armColor: 0x67e8f9,
    rot: [0.45, -0.35, 0.22], viewDistance: 20000, viewOffset: [0.32, 0.48, 0.82],
    physical: { distanceLy: 163000, diameterLy: 32200 },
    proxy: { kind: 'irregular', aspect: 0.78, tilt: 0.4, handoffNear: 110000, handoffFar: 180000 }, seed: 27757,
  },
  {
    id: 'smc', name: 'Small Magellanic Cloud', type: 'Dwarf Irregular Galaxy', system: 'Local Group', galaxy: 'SMC',
    desc: 'Tidal-warped dwarf irregular companion to LMC.',
    facts: ['200,000 ly · 18,900 ly dia'],
    canon: raDecDistToCanonical(13.158, -72.800, galaxyDistMlyToUnits(0.200)), maxRenderDist: 230000, count: 6500, radius: 7500, thickness: 1800,
    morphology: 'irregular', barFrac: 0.25, coreColor: 0xe6f8ff, armColor: 0x60a5fa,
    rot: [-0.35, 0.6, 0.42], viewDistance: 14000, viewOffset: [0.42, 0.35, 0.84],
    physical: { distanceLy: 200000, diameterLy: 18900 },
    proxy: { kind: 'irregular', aspect: 0.65, tilt: -0.5, handoffNear: 110000, handoffFar: 180000 }, seed: 27769,
  },
  {
    id: 'andromeda-m31', name: 'Andromeda Galaxy (M31)', type: 'Giant Inclined Spiral (SAB(s)b)', system: 'Local Group', galaxy: 'Andromeda (M31)',
    desc: 'Largest spiral in Local Group (~2.54 Mly), with satellites M32 & M110.',
    facts: ['2.54 Mly · 152,000 ly dia'],
    canon: raDecDistToCanonical(10.685, 41.269, galaxyDistMlyToUnits(2.54)), maxRenderDist: 235000, count: 20000, radius: 48000, thickness: 3600,
    morphology: 'spiral', arms: 4, barFrac: 0.08, coreColor: 0xfff0c8, armColor: 0x7dd3fc, dustCount: 2200,
    rot: [1.18, 0.28, -0.35], viewDistance: 68000, viewOffset: [0.28, 0.34, 0.9],
    views: [{ label: 'TILTED (77°)', offset: [0.28, 0.34, 0.9], dist: 68000 }, { label: 'FACE-ON', offset: [0.18, 0.96, 0.22], dist: 72000 }, { label: 'DUST EDGE', offset: [0.92, 0.1, 0.38], dist: 60000 }],
    physical: { distanceMly: 2.54, diameterLy: 152000 },
    proxy: { kind: 'spiral', aspect: 0.36, tilt: 0.52, handoffNear: 130000, handoffFar: 210000 }, seed: 27778,
  },
  {
    id: 'triangulum-m33', name: 'Triangulum Galaxy (M33)', type: 'Open Flocculent Spiral (SA(s)cd)', system: 'Local Group', galaxy: 'Triangulum (M33)',
    desc: 'Open-armed spiral galaxy packed with HII nurseries including NGC 604.',
    facts: ['2.73 Mly · 60,000 ly dia'],
    canon: raDecDistToCanonical(23.462, 30.660, galaxyDistMlyToUnits(2.73)), maxRenderDist: 230000, count: 13000, radius: 22000, thickness: 1400,
    morphology: 'open-spiral', arms: 3, coreColor: 0xe6f8ff, armColor: 0x4de8e0, dustCount: 600, coreScale: 0.045,
    rot: [0.42, -0.25, 0.15], viewDistance: 34000, viewOffset: [0.18, 0.78, 0.6],
    views: [{ label: 'FACE-ON', offset: [0.18, 0.82, 0.54], dist: 34000 }, { label: 'LOW ANGLE', offset: [0.75, 0.24, 0.61], dist: 32000 }],
    physical: { distanceMly: 2.73, diameterLy: 60000 },
    proxy: { kind: 'spiral', aspect: 0.72, tilt: -0.25, handoffNear: 110000, handoffFar: 185000 }, seed: 27793,
  },
  {
    id: 'centaurus-a', name: 'Centaurus A (NGC 5128)', type: 'Active Radio Elliptical + Dust Band', system: 'Centaurus Group', galaxy: 'Centaurus A',
    desc: 'Nearest active radio galaxy—a massive elliptical split by a thick warped merger dust lane and dual relativistic jets.',
    facts: ['~12 Mly · ~100,000 ly · Twin radio/X-ray jets'],
    canon: raDecDistToCanonical(201.365, -43.019, galaxyDistMlyToUnits(12.0)), maxRenderDist: 230000, count: 12000, radius: 28000, thickness: 20000,
    morphology: 'elliptical', coreColor: 0xfff0d2, armColor: 0xe8b95a, viewDistance: 44000, viewOffset: [0.35, 0.16, 0.92],
    views: [{ label: 'DUST BAND VIEW', offset: [0.35, 0.16, 0.92], dist: 44000 }, { label: 'JET AXIS', offset: [0.75, 0.45, 0.48], dist: 48000 }],
    physical: { distanceMly: 12.0, diameterLy: 100000 },
    proxy: { kind: 'elliptical', aspect: 0.85, tilt: 0.1, handoffNear: 115000, handoffFar: 195000 }, seed: 27806,
  },
  {
    id: 'sombrero-m104', name: 'Sombrero Galaxy (M104)', type: 'Edge-On Unbarred Spiral / Spheroid', system: 'Virgo II', galaxy: 'Sombrero (M104)',
    desc: 'Iconic luminous spheroidal bulge encircled by a razor-sharp symmetric equatorial dust lane.',
    facts: ['~31 Mly · ~100,000 ly · Iconic dust lane & halo'],
    canon: raDecDistToCanonical(189.998, -11.623, galaxyDistMlyToUnits(31.0)), maxRenderDist: 235000, count: 16000, radius: 30000, thickness: 950,
    morphology: 'sombrero', coreColor: 0xfff4d6, armColor: 0xe8c47a, coreScale: 0.14,
    rot: [0.08, 0.22, -0.05], viewDistance: 46000, viewOffset: [0.22, 0.09, 0.97],
    views: [{ label: 'SOMBRERO EDGE', offset: [0.22, 0.09, 0.97], dist: 46000 }, { label: 'TOP-DOWN RING', offset: [0.1, 0.96, 0.25], dist: 50000 }],
    physical: { distanceMly: 31.0, diameterLy: 100000 },
    proxy: { kind: 'spiral', aspect: 0.28, tilt: 0.08, handoffNear: 120000, handoffFar: 200000 }, seed: 27827,
  },
  {
    id: 'whirlpool-m51', name: 'Whirlpool Galaxy (M51)', type: 'Grand-Design Spiral + NGC 5195', system: 'Canes Venatici', galaxy: 'Whirlpool (M51)',
    desc: 'Textbook two-arm grand-design spiral connected to yellowish dwarf companion NGC 5195.',
    facts: ['~31 Mly · ~77,000 ly · Interacting with NGC 5195'],
    canon: raDecDistToCanonical(202.470, 47.195, galaxyDistMlyToUnits(31.0)), maxRenderDist: 235000, count: 16000, radius: 28000, thickness: 1800,
    morphology: 'spiral', arms: 2, coreColor: 0xfff0cc, armColor: 0x60a5fa, dustCount: 1800,
    rot: [0.32, 0.18, 0.12], viewDistance: 46000, viewOffset: [0.16, 0.88, 0.45],
    views: [{ label: 'FACE-ON SPIRAL', offset: [0.16, 0.88, 0.45], dist: 46000 }, { label: 'COMPANION BRIDGE', offset: [0.68, 0.48, 0.55], dist: 42000 }],
    physical: { distanceMly: 31.0, diameterLy: 77000 },
    proxy: { kind: 'spiral', aspect: 0.78, tilt: 0.2, handoffNear: 120000, handoffFar: 200000 }, seed: 27840,
  },
  {
    id: 'messier-87', name: 'Messier 87 (Virgo A)', type: 'Supergiant Elliptical (E+0-1 pec)', system: 'Virgo Cluster', galaxy: 'Messier 87',
    desc: 'Supergiant elliptical at Virgo Cluster heart launching a 5,000-ly relativistic jet.',
    facts: ['54.5 Mly · 15,000 globular clusters'],
    canon: raDecDistToCanonical(187.706, 12.391, galaxyDistMlyToUnits(54.5)), maxRenderDist: 240000, count: 15000, radius: 38000, thickness: 28000,
    morphology: 'elliptical', coreColor: 0xfff2cf, armColor: 0xe8a85a, viewDistance: 56000, viewOffset: [0.62, 0.28, 0.73],
    views: [{ label: 'HALO & JET', offset: [0.62, 0.28, 0.73], dist: 56000 }, { label: 'JET SPINE', offset: [0.28, 0.65, 0.7], dist: 38000 }, { label: 'M87* CORE', offset: [0.35, 0.28, 0.89], dist: 155 }],
    physical: { distanceMly: 54.5, diameterLy: 126000 },
    proxy: { kind: 'elliptical', aspect: 0.88, tilt: 0.2, handoffNear: 125000, handoffFar: 215000 }, seed: 27851,
  },
  {
    id: 'hoags-object', name: "Hoag's Object", type: 'Ring Galaxy ((RP)E0)', system: 'Serpens Void', galaxy: "Hoag's Object",
    desc: 'Rare ring galaxy (~600 Mly away) featuring a spherical golden old-star core inside a detached ring of hot young blue stars.',
    facts: ['~600 Mly · ~120,000 ly diameter'],
    canon: raDecDistToCanonical(229.305, 21.585, galaxyDistMlyToUnits(600.0)), maxRenderDist: 235000, count: 12000, radius: 34000, thickness: 2200,
    morphology: 'ring', coreColor: 0xffdf9a, armColor: 0x38bdf8, coreScale: 0.08,
    rot: [0.35, 0.1, 0.15], viewDistance: 52000, viewOffset: [0.15, 0.82, 0.55],
    views: [{ label: 'RING FACE-ON', offset: [0.15, 0.82, 0.55], dist: 52000 }, { label: 'OBLIQUE RING', offset: [0.62, 0.35, 0.7], dist: 48000 }],
    physical: { distanceMly: 600, diameterLy: 120000 },
    proxy: { kind: 'ring', aspect: 0.85, tilt: 0.1, handoffNear: 120000, handoffFar: 205000 }, seed: 27879,
  },
  {
    id: 'the-fractured-galaxy', name: 'The Fractured Galaxy', type: 'Interacting Tidal Merger Pair', system: 'Intergalactic Void', galaxy: 'Fractured Pair',
    desc: 'Two skewed galaxies locked mid-collision with sweeping tidal star tails.',
    facts: ['(-640000, 190000, -520000)'],
    canon: [-640000, 190000, -520000], maxRenderDist: 230000, count: 14000, radius: 34000, thickness: 2800,
    morphology: 'interacting', coreColor: 0xffd28a, armColor: 0xa78bfa,
    rot: [0.35, 0.45, -0.22], viewDistance: 52000, viewOffset: [0.35, 0.58, 0.74],
    proxy: { kind: 'interacting', aspect: 0.65, tilt: 0.4, handoffNear: 120000, handoffFar: 195000 },
    seed: 27888, layer: 'imaginary',
  },
];
