import * as THREE from 'three';
import type { QualityProfile } from '../core/QualityProfile';
import { generateCloudTexture, generateRingTexture } from '../utils/cloudRingTextures';
import { Disposables } from '../utils/disposables';
import { generateSolarPlanetMaps } from '../utils/planetTextures';
import {
  ATMOSPHERE_FRAGMENT_SHADER,
  ATMOSPHERE_VERTEX_SHADER,
} from '../shaders/solar/atmosphere';

/**
 * Planet builder ported from the legacy factory `createPlanet`
 * (lines 24966–25082): axially tilted group, sphere with eager-baked
 * procedural maps, optional cloud shell (1.018R, counter-rotating) and
 * fresnel atmosphere (1.12R BackSide), radial-UV rings, tracked disposal.
 * Texture resolutions are scaled by `quality.particleMultiplier`.
 */

/** Legacy factory rings shape (lines 25048–25066): absolute render units. */
export interface SolarRingsSpec {
  inner?: number;
  outer?: number;
  color?: THREE.ColorRepresentation;
  opacity?: number;
}

export interface SolarAtmosphereSpec {
  color?: THREE.ColorRepresentation;
  intensity?: number;
}

export interface SolarPlanetSpec {
  id: string;
  preset: string;
  radius: number;
  seed: number;
  axialTiltRad: number;
  /** Legacy factory `rotationSpeed` in rad/sim-day (line 25072). */
  rotationSpeed: number;
  quality: QualityProfile;
  biome?: string;
  clouds?: boolean;
  atmosphere?: false | SolarAtmosphereSpec;
  rings?: SolarRingsSpec;
}

export interface BuiltSolarPlanet {
  group: THREE.Group;
  surfaceMesh: THREE.Mesh;
  cloudMesh: THREE.Mesh | null;
  atmoMaterial: THREE.ShaderMaterial | null;
  updateSpin: (deltaDays: number) => void;
  dispose: () => void;
}

const PRESET_BIOMES: Record<string, string> = {
  mercury: 'rocky',
  venus: 'terrestrial',
  earth: 'ocean',
  mars: 'rocky',
  jupiter: 'gas',
  saturn: 'gas',
  uranus: 'ice',
  neptune: 'ice',
  pluto: 'ice',
  ceres: 'rocky',
  moon: 'rocky',
  io: 'volcanic',
  europa: 'ice',
  enceladus: 'ice',
  titan: 'terrestrial',
  ganymede: 'rocky',
  callisto: 'rocky',
  charon: 'rocky',
};

const ATMO_COLORS: Record<string, number> = {
  rocky: 0xe69c5c,
  ocean: 0x4de8e0,
  volcanic: 0xff5a26,
  terrestrial: 0x3be8b0,
  ice: 0xa6e4ff,
  gas: 0x9ac6ff,
};

export function createSolarPlanet(spec: SolarPlanetSpec): BuiltSolarPlanet {
  const { quality, preset, radius, seed } = spec;
  const biome = spec.biome ?? PRESET_BIOMES[preset] ?? 'rocky';
  const disposables = new Disposables();
  const track = <T extends { dispose: () => void }>(item: T): T => disposables.track(item);

  const group = new THREE.Group();
  group.name = spec.id;
  group.rotation.z = spec.axialTiltRad;

  const isUltraHero = ['earth', 'mars', 'jupiter', 'saturn', 'pluto'].includes(preset);
  const isHero = isUltraHero || radius >= 1.4;
  const mapW = quality.scaledDimension(isUltraHero ? 384 : isHero ? 256 : 160);
  const mapH = quality.scaledDimension(isUltraHero ? 192 : isHero ? 128 : 80);
  const segScale = quality.isMobile ? 0.7 : 1;
  const segsW = Math.max(12, Math.round((radius >= 2.0 ? 48 : radius >= 0.9 ? 36 : 24) * segScale));
  const segsH = Math.max(8, Math.round(segsW * 0.72));

  const maps = generateSolarPlanetMaps(preset, biome, seed, mapW, mapH);
  track(maps.map);
  track(maps.bumpMap);
  track(maps.roughnessMap);
  if (maps.emissiveMap) track(maps.emissiveMap);

  const materialParams: THREE.MeshStandardMaterialParameters = {
    map: maps.map,
    bumpMap: maps.bumpMap,
    bumpScale: biome === 'gas' ? 0.015 : radius * 0.028,
    roughnessMap: maps.roughnessMap,
    roughness: 1.0,
    metalness: 0.04,
  };
  if (maps.emissiveMap) {
    materialParams.emissive = new THREE.Color(0xffffff);
    materialParams.emissiveMap = maps.emissiveMap;
    materialParams.emissiveIntensity = biome === 'volcanic' ? 1.35 : preset === 'earth' ? 0.65 : 0.9;
  }
  const surfaceMesh = new THREE.Mesh(
    track(new THREE.SphereGeometry(radius, segsW, segsH)),
    track(new THREE.MeshStandardMaterial(materialParams)),
  );
  group.add(surfaceMesh);

  let cloudMesh: THREE.Mesh | null = null;
  if (spec.clouds) {
    const isVenus = preset === 'venus';
    const cloudTex = track(
      generateCloudTexture(
        seed,
        quality.scaledDimension(isHero ? 256 : 160),
        quality.scaledDimension(isHero ? 128 : 80),
        isVenus ? [246, 222, 162] : [235, 248, 255],
        isVenus ? 0.3 : 0.52,
      ),
    );
    cloudMesh = new THREE.Mesh(
      track(new THREE.SphereGeometry(radius * 1.018, Math.max(16, Math.round(36 * segScale)), Math.max(12, Math.round(24 * segScale)))),
      track(
        new THREE.MeshStandardMaterial({
          map: cloudTex,
          transparent: true,
          depthWrite: false,
          opacity: isVenus ? 0.78 : 0.82,
          roughness: 0.9,
        }),
      ),
    );
    group.add(cloudMesh);
  }

  let atmoMaterial: THREE.ShaderMaterial | null = null;
  if (spec.atmosphere !== false) {
    const atmoColor = spec.atmosphere?.color ?? ATMO_COLORS[biome] ?? 0x9ac6ff;
    const atmoIntensity = spec.atmosphere?.intensity ?? (biome === 'rocky' ? 0.55 : 0.95);
    atmoMaterial = track(
      new THREE.ShaderMaterial({
        transparent: true,
        depthWrite: false,
        side: THREE.BackSide,
        blending: THREE.AdditiveBlending,
        uniforms: {
          uColor: { value: new THREE.Color(atmoColor) },
          uIntensity: { value: atmoIntensity },
          uSunDir: { value: new THREE.Vector3(1, 0.15, 0.3).normalize() },
        },
        vertexShader: ATMOSPHERE_VERTEX_SHADER,
        fragmentShader: ATMOSPHERE_FRAGMENT_SHADER,
      }),
    );
    const atmoMesh = new THREE.Mesh(
      track(new THREE.SphereGeometry(radius * 1.12, Math.max(16, Math.round(32 * segScale)), Math.max(12, Math.round(22 * segScale)))),
      atmoMaterial,
    );
    group.add(atmoMesh);
  }

  if (spec.rings) {
    const innerR = spec.rings.inner ?? radius * 1.42;
    const outerR = spec.rings.outer ?? radius * 2.35;
    const ringColor = spec.rings.color ?? 0x9cd8e6;
    const ringGeo = track(new THREE.RingGeometry(innerR, outerR, 96, 1));
    const posAttr = ringGeo.attributes.position;
    const uvAttr = ringGeo.attributes.uv;
    const v3 = new THREE.Vector3();
    for (let i = 0; i < posAttr.count; i++) {
      v3.fromBufferAttribute(posAttr, i);
      uvAttr.setXY(i, (v3.length() - innerR) / (outerR - innerR), 0.5);
    }
    const ringTex = track(
      generateRingTexture(seed, ringColor, preset === 'saturn', quality.scaledDimension(512)),
    );
    const ringMesh = new THREE.Mesh(
      ringGeo,
      track(
        new THREE.MeshStandardMaterial({
          map: ringTex,
          transparent: true,
          opacity: spec.rings.opacity ?? 0.92,
          side: THREE.DoubleSide,
          depthWrite: false,
          roughness: 0.72,
        }),
      ),
    );
    ringMesh.rotation.x = Math.PI * 0.5;
    group.add(ringMesh);
  }

  const spinPerDay = spec.rotationSpeed;
  return {
    group,
    surfaceMesh,
    cloudMesh,
    atmoMaterial,
    updateSpin: (deltaDays: number) => {
      surfaceMesh.rotation.y += deltaDays * spinPerDay;
      if (cloudMesh) cloudMesh.rotation.y += deltaDays * spinPerDay * 1.28;
    },
    dispose: () => disposables.disposeAll(),
  };
}
