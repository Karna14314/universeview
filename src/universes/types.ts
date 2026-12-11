import type * as THREE from 'three';
import type { QualityProfile } from '../core/QualityProfile';
import type { Navigation } from '../core/Navigation';
import type { FloatingOrigin } from '../core/FloatingOrigin';

/** How a universe is primarily navigated by default. */
export type NavMode = 'orbit' | 'free-flight' | 'flythrough';

/** Legacy cosmos layers (data-layer chips, legacy lines 219–224). */
export type UniverseLayer = 'real' | 'theoretical' | 'imaginary';

export interface ViewPreset {
  label: string;
  offset: [number, number, number];
  dist: number;
}

/** A selectable celestial body, attached to its (invisible) hit proxy. */
export interface SelectableInfo {
  id?: string;
  name: string;
  type: string;
  category?: string;
  system?: string;
  galaxy?: string;
  credibility?: string;
  description: string;
  facts: string[];
  tags?: string[];
  habitable?: boolean;
  /** Object the camera focuses on when selected. */
  focusObject: THREE.Object3D;
  /** Camera distance used for the close-up view. */
  viewDistance: number;
  viewOffset?: [number, number, number];
  views?: ViewPreset[];
  localOffset?: [number, number, number];
  canonical?: [number, number, number];
  ra?: number;
  dec?: number;
  magnitude?: number;
  spectral?: string;
  constellation?: string;
  physical?: {
    distanceLy?: number;
    distanceMly?: number;
    semiMajorAxisAU?: number;
    semiMajorAxisKm?: number;
    periodDays?: number;
    massSolar?: number | string;
    diameterLy?: number;
  };
  /** Cosmos layer for filtering (defaults to the universe's primary layer). */
  layer?: UniverseLayer;
}

/**
 * Contract for one universe/galaxy module.
 *
 * One implementation per file under `src/universes/`, under 400 lines.
 * `init` builds everything into the shared scene (attaching sectors to
 * {@link FloatingOrigin} when provided), `update` advances it per frame,
 * and `dispose` releases every geometry/material/texture it created.
 */
export interface IUniverse {
  /** Stable machine id, e.g. `'solar-system'`, `'milky-way'`. */
  readonly id: string;
  /** Human-readable display name. */
  readonly name: string;
  /** Default navigation mode when this universe becomes active. */
  readonly defaultNavMode: NavMode;
  /** Cosmos layers this universe belongs to (legacy layer chips). */
  readonly layers?: UniverseLayer[];
  /** Camera distance for the default (whole-realm) view on activation. */
  readonly defaultCameraDistance?: number;
  /** Anchor object for reset/system views (defaults to the scene origin). */
  readonly focusAnchor?: THREE.Object3D;

  init(
    scene: THREE.Scene,
    quality: QualityProfile,
    nav: Navigation,
    floatingOrigin?: FloatingOrigin,
  ): void;
  update(dt: number, elapsed: number, simDays?: number): void;
  dispose(): void;
}
