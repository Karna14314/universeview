import * as THREE from 'three';
import type { Navigation } from '../core/Navigation';
import type { WorldManager } from '../core/WorldManager';
import type { SelectableInfo } from '../universes/types';

export type MapScale = 'LOCAL' | 'STARS' | 'GALAXY' | 'COSMOS';

interface MapPoint {
  id: string;
  label: string;
  color: string;
  px: number;
  py: number;
  dist?: number;
  info?: SelectableInfo;
}

const STAR_NODES = [
  { id: 'sun', label: 'Sol', color: '#fde047' },
  { id: 'alpha-centauri-a', label: 'α Cen', color: '#fbbf24' },
  { id: 'sirius-a', label: 'Sirius', color: '#7dd3fc' },
  { id: 'albireo-a', label: 'Albireo', color: '#f59e0b' },
  { id: 'trappist-1', label: 'TRAPPIST-1', color: '#f87171' },
  { id: '55-cancri-a', label: '55 Cnc', color: '#fb923c' },
  { id: 'kepler-16a', label: 'Kepler-16', color: '#fb923c' },
  { id: 'kepler-47a', label: 'Kepler-47', color: '#38bdf8' },
  { id: 'hr-8799', label: 'HR 8799', color: '#bae6fd' },
  { id: 'hl-tauri', label: 'HL Tau', color: '#fb923c' },
  { id: 'betelgeuse', label: 'Betelgeuse', color: '#ef4444' },
  { id: 'rigel', label: 'Rigel', color: '#60a5fa' },
  { id: 'asterion', label: 'Nacre', color: '#ffd478' },
  { id: 'vespers-lantern', label: 'Vesper', color: '#ff6b57' },
  { id: 'twinwake-a', label: 'Twinwake', color: '#38bdf8' },
  { id: 'the-quiet-engine', label: 'Quiet Eng', color: '#b47aff' },
  { id: 'the-seam', label: 'The Seam', color: '#4de8e0' },
  { id: 'the-glass-cathedral', label: 'Cathedral', color: '#67e8f9' },
  { id: 'pendulum-court', label: 'Pendulum Ct', color: '#f59e0b' },
];

const GALAXY_NODES = [
  { id: 'sun', label: 'Sol', color: '#fde047' },
  { id: 'orion-spur', label: 'Orion Spur', color: '#38bdf8' },
  { id: 'sagittarius-a-star', label: 'Sgr A*', color: '#fb923c' },
  { id: 'cygnus-x1', label: 'Cyg X-1', color: '#38bdf8' },
  { id: 'psr-b1257-12', label: 'Lich PSR', color: '#67e8f9' },
  { id: 'crab-pulsar', label: 'Crab M1', color: '#67e8f9' },
  { id: 'wr-124', label: 'WR 124', color: '#a78bfa' },
  { id: 'sgr-1806-20', label: 'Magnetar', color: '#f472b6' },
  { id: 'morris-thorne-throat', label: 'Wormhole', color: '#4de8e0' },
  { id: 'gargantua-blanet-system', label: 'Gargantua', color: '#f59e0b' },
  { id: 'borrowed-star', label: 'Microlens', color: '#4de8e0' },
  { id: 'the-cold-threshold', label: 'Cold TDE', color: '#fb923c' },
  { id: 'asterion', label: 'Nacre', color: '#4de8e0' },
  { id: 'pendulum-court', label: 'Pendulum', color: '#f59e0b' },
  { id: 'the-pelagic-nursery', label: 'Nursery', color: '#2dd4bf' },
  { id: 'the-binary-abyss', label: 'Binary Abyss', color: '#a855f7' },
];

const COSMOS_NODES = [
  { id: 'milky-way', label: 'Milky Way', color: '#4de8e0' },
  { id: 'lmc', label: 'LMC', color: '#67e8f9' },
  { id: 'smc', label: 'SMC', color: '#60a5fa' },
  { id: 'andromeda-m31', label: 'Andromeda M31', color: '#fde68a' },
  { id: 'triangulum-m33', label: 'Triangulum M33', color: '#5eead4' },
  { id: 'centaurus-a', label: 'Centaurus A', color: '#93c5fd' },
  { id: 'sombrero-m104', label: 'Sombrero M104', color: '#fde047' },
  { id: 'whirlpool-m51', label: 'Whirlpool M51', color: '#60a5fa' },
  { id: 'messier-87', label: 'Messier 87', color: '#f59e0b' },
  { id: 'hoags-object', label: "Hoag's Obj", color: '#38bdf8' },
  { id: 'the-silent-observatory', label: 'Observatory', color: '#e8b95a' },
  { id: 'the-fractured-galaxy', label: 'Fractured', color: '#c084fc' },
];

const COSMOS_LABEL_HINTS: Record<string, { dx: number; dy: number; align: 'left' | 'right' }> = {
  'triangulum-m33': { dx: 5, dy: 11, align: 'left' },
  'andromeda-m31': { dx: 5, dy: -5, align: 'left' },
  'sombrero-m104': { dx: 5, dy: 3, align: 'left' },
  'whirlpool-m51': { dx: 5, dy: -6, align: 'left' },
  'hoags-object': { dx: -5, dy: -4, align: 'right' },
  'centaurus-a': { dx: -5, dy: 3, align: 'right' },
  lmc: { dx: -5, dy: -4, align: 'right' },
  smc: { dx: -5, dy: 9, align: 'right' },
  'the-silent-observatory': { dx: 6, dy: 10, align: 'left' },
  'milky-way': { dx: 6, dy: -4, align: 'left' },
};

export function formatDist(d: number): string {
  if (d >= 1_000_000) return `${(d / 1_000_000).toFixed(2)} Mu`;
  if (d >= 10_000) return `${(d / 1_000).toFixed(1)} ku`;
  return `${d.toFixed(1)} u`;
}

/**
 * 4-scale + Local Zoom radar (exact port of legacy lines 28516–28866).
 */
export class Minimap {
  private readonly canvas: HTMLCanvasElement;
  private readonly ctx: CanvasRenderingContext2D | null;
  private readonly world: WorldManager;
  private readonly nav: Navigation;
  private mapScale: MapScale = 'STARS';
  private mapZoomed = false;
  private zoomRadius = 5000;
  private hovered: MapPoint | null = null;
  private currentPts: MapPoint[] = [];

  constructor(canvas: HTMLCanvasElement, world: WorldManager, nav: Navigation) {
    this.canvas = canvas;
    this.ctx = canvas.getContext('2d');
    this.world = world;
    this.nav = nav;

    canvas.addEventListener('click', (e) => {
      const best = this.pickPoint(e, this.mapZoomed ? 28 : 18);
      if (best?.info) this.world.previewSelection(best.info);
    });
    canvas.addEventListener('dblclick', (e) => {
      const best = this.pickPoint(e, this.mapZoomed ? 28 : 18);
      if (best?.info) this.world.travelTo(best.info);
    });
    canvas.addEventListener('mousemove', (e) => {
      this.hovered = this.pickPoint(e, this.mapZoomed ? 22 : 14);
      canvas.style.cursor = this.hovered ? 'pointer' : 'crosshair';
    });
    canvas.addEventListener('mouseleave', () => {
      this.hovered = null;
      canvas.style.cursor = 'default';
    });
    canvas.addEventListener(
      'wheel',
      (e) => {
        if (!this.mapZoomed) return;
        e.preventDefault();
        const factor = e.deltaY > 0 ? 1.2 : 0.82;
        this.zoomRadius = THREE.MathUtils.clamp(Math.round(this.zoomRadius * factor), 600, 25000);
      },
      { passive: false },
    );
  }

  setScale(scale: MapScale): void {
    this.mapScale = scale;
  }

  toggleZoomMap(): boolean {
    this.mapZoomed = !this.mapZoomed;
    return this.mapZoomed;
  }

  private pickPoint(e: MouseEvent, maxDist: number): MapPoint | null {
    const rect = this.canvas.getBoundingClientRect();
    if (!rect.width || !rect.height) return null;
    const mx = (e.clientX - rect.left) * (this.canvas.width / rect.width);
    const my = (e.clientY - rect.top) * (this.canvas.height / rect.height);
    let best: MapPoint | null = null;
    let bestD = maxDist;
    for (const item of this.currentPts) {
      const d = Math.hypot(mx - item.px, my - item.py);
      if (d < bestD) {
        bestD = d;
        best = item;
      }
    }
    return best;
  }

  private projectCoord(wx: number, wz: number, scaleMode: MapScale): { px: number; py: number } {
    const w = this.canvas.width;
    const h = this.canvas.height;
    if (scaleMode === 'STARS') {
      const dx = wx - 4200;
      const dz = wz - 2600;
      const d = Math.hypot(dx, dz);
      if (d < 80) return { px: w * 0.46, py: h * 0.5 };
      const rMap = Math.min(88, Math.log10(d / 1100 + 1) * 74);
      const ang = Math.atan2(dz, dx);
      return { px: w * 0.46 + Math.cos(ang) * rMap, py: h * 0.5 + Math.sin(ang) * rMap };
    }
    if (scaleMode === 'GALAXY') {
      return { px: w * 0.52 + (wx - 24000) * 0.0018, py: h * 0.5 + (wz + 18000) * 0.0018 };
    }
    if (scaleMode === 'COSMOS') {
      const dx = wx - 24000;
      const dz = wz + 18000;
      const d = Math.hypot(dx, dz);
      if (d < 1000) return { px: w * 0.5, py: h * 0.54 };
      const rMap = Math.log10(d / 45000 + 1) * 41;
      const ang = Math.atan2(dz, dx);
      return { px: w * 0.5 + Math.cos(ang) * rMap, py: h * 0.54 + Math.sin(ang) * rMap };
    }
    return { px: w * 0.5, py: h * 0.5 };
  }

  private getMapPoints(selectables: SelectableInfo[]): MapPoint[] {
    const w = this.canvas.width;
    const h = this.canvas.height;
    const pts: MapPoint[] = [];
    const fo = this.world.floatingOrigin;
    const camC = fo.getCameraCanonicalPos();
    const byId = new Map<string, SelectableInfo>();
    for (const s of selectables) {
      if (s.id) byId.set(s.id, s);
      const low = s.name.toLowerCase();
      byId.set(low, s);
      byId.set(low.replace(/[^a-z0-9]+/g, '-'), s);
    }
    const resolveNode = (id: string, label: string): SelectableInfo | undefined =>
      byId.get(id) ??
      byId.get(label.toLowerCase()) ??
      (id === 'sun' ? byId.get('sun (sol)') : undefined) ??
      (id === 'asterion' ? byId.get('asterion (nacre)') : undefined) ??
      (id === 'vespers-lantern' ? byId.get("vesper's lantern") : undefined);

    if (this.mapZoomed) {
      const R = this.zoomRadius;
      const maxPx = Math.min(w, h) * 0.42;
      for (const e of selectables) {
        if (e.category === 'Galaxies') continue;
        const p = fo.getObjectCanonicalPos(e.focusObject, e.localOffset, e.canonical);
        const dx = p.x - camC.x;
        const dz = p.z - camC.z;
        const r = Math.hypot(dx, dz);
        if (r > R) continue;
        const ang = Math.atan2(dz, dx);
        const pxR = r <= 0 ? 0 : maxPx * Math.sqrt(r / R);
        pts.push({
          id: e.id ?? e.name, label: e.name, dist: r, info: e,
          color: e.category === 'Stars' ? '#ffd478' : e.category === 'Moons' ? '#93c5fd' : '#4de8e0',
          px: w * 0.5 + Math.cos(ang) * pxR, py: h * 0.5 + Math.sin(ang) * pxR,
        });
      }
      return pts;
    }

    if (this.mapScale === 'LOCAL') {
      let anchor = camC;
      const sel = this.world.getSelected();
      if (sel) {
        const sp = fo.getObjectCanonicalPos(sel.focusObject, sel.localOffset, sel.canonical);
        if (Math.hypot(sp.x - camC.x, sp.y - camC.y, sp.z - camC.z) < 5000) anchor = sp;
      }
      for (const e of selectables) {
        if (e.category === 'Galaxies') continue;
        const p = fo.getObjectCanonicalPos(e.focusObject, e.localOffset, e.canonical);
        const dx = p.x - anchor.x;
        const dz = p.z - anchor.z;
        if (Math.hypot(dx, dz) <= 320) {
          pts.push({
            id: e.id ?? e.name, label: e.name, info: e,
            color: e.category === 'Stars' ? '#ffd478' : e.category === 'Moons' ? '#93c5fd' : '#4de8e0',
            px: w * 0.5 + dx * 0.34, py: h * 0.5 + dz * 0.34,
          });
        }
      }
      return pts;
    }

    const list = this.mapScale === 'STARS' ? STAR_NODES : this.mapScale === 'GALAXY' ? GALAXY_NODES : COSMOS_NODES;
    for (const n of list) {
      const info = resolveNode(n.id, n.label);
      if (!info) continue;
      const p = fo.getObjectCanonicalPos(info.focusObject, info.localOffset, info.canonical);
      const proj = this.projectCoord(p.x, p.z, this.mapScale);
      pts.push({ id: n.id, label: n.label, color: n.color, px: proj.px, py: proj.py, info });
    }
    return pts;
  }

  draw(selectables: SelectableInfo[]): void {
    const ctx = this.ctx;
    if (!ctx) return;
    const w = this.canvas.width;
    const h = this.canvas.height;
    ctx.clearRect(0, 0, w, h);

    if (this.mapZoomed) {
      ctx.fillStyle = 'rgba(77, 232, 224, 0.9)';
      ctx.font = '700 11px Segoe UI, sans-serif';
      ctx.textAlign = 'left';
      ctx.fillText('LOCAL VIEW', 8, 14);
      ctx.fillStyle = 'rgba(206,228,235,0.55)';
      ctx.font = '8.5px Segoe UI, sans-serif';
      ctx.fillText(`r ≤ ${this.zoomRadius} u (scroll)`, 8, 26);
    }

    ctx.strokeStyle = 'rgba(77, 232, 224, 0.13)';
    ctx.lineWidth = 1;
    const center = this.mapZoomed ? { px: w * 0.5, py: h * 0.5 }
      : this.mapScale === 'STARS' ? this.projectCoord(4200, 2600, 'STARS')
      : this.mapScale === 'GALAXY' ? this.projectCoord(24000, -18000, 'GALAXY')
      : this.mapScale === 'LOCAL' ? { px: w * 0.5, py: h * 0.5 }
      : { px: w * 0.5, py: h * 0.54 };
    for (const r of [24, 54, 84]) {
      ctx.beginPath();
      ctx.arc(center.px, center.py, r, 0, Math.PI * 2);
      ctx.stroke();
    }

    const pts = this.getMapPoints(selectables);
    this.currentPts = pts;
    const sel = this.world.getSelected();
    const selKey = sel?.id ?? sel?.name ?? '';
    const ordered = [...pts.filter((p) => p.id !== selKey), ...pts.filter((p) => p.id === selKey)];

    for (const pt of ordered) {
      const isSel = pt.id === selKey;
      ctx.fillStyle = pt.color;
      ctx.beginPath();
      ctx.arc(pt.px, pt.py, isSel ? (this.mapZoomed ? 5.5 : 4.2) : this.mapZoomed ? 3.4 : 2.6, 0, Math.PI * 2);
      ctx.fill();
      if (isSel) {
        ctx.strokeStyle = '#4de8e0';
        ctx.beginPath();
        ctx.arc(pt.px, pt.py, this.mapZoomed ? 10 : 7.5, 0, Math.PI * 2);
        ctx.stroke();
      }
    }

    const placedBoxes: Array<{ x: number; y: number }> = [];
    for (const pt of [...ordered].reverse()) {
      const isSel = pt.id === selKey;
      if (this.mapScale === 'LOCAL' && !isSel && pts.length >= 16) continue;
      const hint = this.mapScale === 'COSMOS' ? COSMOS_LABEL_HINTS[pt.id] : undefined;
      const ar = hint ? hint.align === 'right' : pt.px > w - 68;
      const lx = hint ? pt.px + hint.dx : ar ? pt.px - 5 : pt.px + 5;
      const ly = hint ? pt.py + hint.dy : pt.py + 3;
      const boxX = ar ? lx - pt.label.length * 4.8 : lx;
      if (!isSel && placedBoxes.some((b) => Math.abs(boxX - b.x) < 38 && Math.abs(ly - b.y) < 10)) continue;
      placedBoxes.push({ x: boxX, y: ly });
      ctx.fillStyle = isSel ? '#e6f2f5' : 'rgba(206, 228, 235, 0.72)';
      ctx.font = isSel ? '600 9px Segoe UI, sans-serif' : '8.5px Segoe UI, sans-serif';
      ctx.textAlign = ar ? 'right' : 'left';
      ctx.fillText(pt.label, lx, ly);
    }

    ctx.textAlign = 'left';
    const camC = this.world.floatingOrigin.getCameraCanonicalPos();
    const cp = this.mapZoomed || this.mapScale === 'LOCAL' ? { px: w * 0.5, py: h * 0.5 } : this.projectCoord(camC.x, camC.z, this.mapScale);
    const selPt = ordered.find((p) => p.id === selKey);
    if (selPt && Math.hypot(selPt.px - cp.px, selPt.py - cp.py) > 8) {
      ctx.save();
      ctx.setLineDash([3, 3]);
      ctx.strokeStyle = 'rgba(77, 232, 224, 0.45)';
      ctx.lineWidth = 1;
      ctx.beginPath();
      ctx.moveTo(cp.px, cp.py);
      ctx.lineTo(selPt.px, selPt.py);
      ctx.stroke();
      ctx.restore();
    }

    if (this.mapZoomed) {
      const fwd = new THREE.Vector3();
      this.nav.camera.getWorldDirection(fwd);
      ctx.save();
      ctx.translate(cp.px, cp.py);
      ctx.rotate(Math.atan2(fwd.z, fwd.x));
      ctx.fillStyle = 'rgba(77, 232, 224, 0.08)';
      ctx.beginPath();
      ctx.moveTo(0, 0);
      ctx.arc(0, 0, 56, -0.42, 0.42);
      ctx.closePath();
      ctx.fill();
      ctx.fillStyle = '#4de8e0';
      ctx.beginPath();
      ctx.moveTo(12, 0);
      ctx.lineTo(-7, 7);
      ctx.lineTo(-3, 0);
      ctx.lineTo(-7, -7);
      ctx.closePath();
      ctx.fill();
      ctx.restore();
    } else {
      ctx.fillStyle = '#4de8e0';
      ctx.beginPath();
      ctx.arc(cp.px, cp.py, 3.2, 0, Math.PI * 2);
      ctx.fill();
    }

    if (this.hovered) {
      const tip = this.hovered.dist != null ? `${this.hovered.label} (${formatDist(this.hovered.dist)})` : this.hovered.label;
      ctx.save();
      ctx.font = '600 9.5px Segoe UI, sans-serif';
      const tw = ctx.measureText(tip).width + 10;
      const tx = THREE.MathUtils.clamp(this.hovered.px + 8, 4, w - tw - 4);
      const ty = THREE.MathUtils.clamp(this.hovered.py - 20, 4, h - 18);
      ctx.fillStyle = 'rgba(6, 14, 24, 0.92)';
      ctx.strokeStyle = 'rgba(77, 232, 224, 0.65)';
      ctx.fillRect(tx, ty, tw, 16);
      ctx.strokeRect(tx, ty, tw, 16);
      ctx.fillStyle = '#e6f2f5';
      ctx.fillText(tip, tx + 5, ty + 11.5);
      ctx.restore();
    }
  }
}
