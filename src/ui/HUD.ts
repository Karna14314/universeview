import type { Navigation, NavigationMode } from '../core/Navigation';
import type { WorldManager } from '../core/WorldManager';
import { Sidebar } from './Sidebar';

export interface HudOptions {
  /** Toggle SolarSystem heliocentric/galactic (existing #frame-toggle). */
  onToggleFrame: () => void;
  /** Whether Galactic Helix is currently active (for the toggle label). */
  isGalactic: () => boolean;
  /** Called on realm switch (lets the host reset per-realm UI state). */
  onRealmSwitch?: (id: string) => void;
}

const SPEED_PRESETS = [0.1, 1, 10, 50, 200, 1000];

const HUD_CSS = `
.uv-hud-btn{background:rgba(77,232,224,.08);border:1px solid rgba(77,232,224,.22);color:#e6f2f5;font-family:Consolas,monospace;font-size:11px;padding:5px 10px;border-radius:6px;cursor:pointer;white-space:nowrap}
.uv-hud-btn:hover{background:rgba(77,232,224,.18)}
.uv-hud-btn.active{background:rgba(77,232,224,.26);color:#4de8e0;border-color:rgba(77,232,224,.55)}
.uv-hud-glass{background:rgba(6,13,24,.74);border:1px solid rgba(77,232,224,.16);border-radius:10px;box-shadow:0 8px 32px rgba(0,0,0,.48);backdrop-filter:blur(12px);color:#e6f2f5;font-family:system-ui,-apple-system,'Segoe UI',sans-serif}
#uv-top-bar{position:fixed;top:calc(14px + env(safe-area-inset-top));left:50%;transform:translateX(-50%);z-index:30;display:flex;align-items:center;gap:10px;padding:7px 12px;pointer-events:none;white-space:nowrap}
#uv-sector-label{font-size:11px;color:rgba(206,228,235,.8);letter-spacing:.04em}
#uv-clock-readout{font-family:Consolas,monospace;font-size:11px;color:#e8b95a;white-space:nowrap}
#uv-gal-imag-banner{position:fixed;top:calc(52px + env(safe-area-inset-top));left:50%;transform:translateX(-50%);z-index:30;display:none;padding:4px 12px;border:1px solid #e8b95a;color:#e8b95a;background:rgba(10,12,24,.78);font-family:Consolas,monospace;font-size:11px;letter-spacing:.12em;border-radius:6px;pointer-events:none}
#uv-bottom-bar{position:fixed;left:50%;transform:translateX(-50%);bottom:calc(14px + env(safe-area-inset-bottom));z-index:31;display:flex;flex-wrap:wrap;justify-content:center;align-items:center;gap:5px;padding:7px 10px;max-width:min(740px,94vw)}
#uv-hint{position:fixed;right:calc(14px + env(safe-area-inset-right));bottom:calc(14px + env(safe-area-inset-bottom));z-index:30;font-size:11px;color:rgba(206,228,235,.75);background:rgba(6,13,24,.6);border:1px solid rgba(77,232,224,.14);border-radius:8px;padding:5px 10px;max-width:26vw}
#uv-joystick{position:fixed;left:calc(22px + env(safe-area-inset-left));bottom:calc(104px + env(safe-area-inset-bottom));z-index:30;width:88px;height:88px;border-radius:50%;border:1px solid rgba(77,232,224,.4);background:rgba(6,13,24,.45);display:none}
#uv-joystick-knob{position:absolute;left:50%;top:50%;width:36px;height:36px;margin:-18px 0 0 -18px;border-radius:50%;background:rgba(77,232,224,.3);border:1px solid rgba(77,232,224,.7)}
#uv-crosshair{position:fixed;left:50%;top:50%;width:28px;height:28px;margin:-14px 0 0 -14px;z-index:29;pointer-events:none;display:none}
#uv-crosshair::before,#uv-crosshair::after{content:'';position:absolute;background:rgba(77,232,224,.78);transition:background .15s,box-shadow .15s}
#uv-crosshair::before{left:13px;top:3px;width:2px;height:22px}
#uv-crosshair::after{top:13px;left:3px;height:2px;width:22px}
#uv-crosshair.target::before,#uv-crosshair.target::after{background:#e8b95a;box-shadow:0 0 8px rgba(232,185,90,.8)}
#uv-crosshair-label{position:fixed;left:50%;top:calc(50% + 20px);transform:translateX(-50%);z-index:29;pointer-events:none;font-family:Consolas,monospace;font-size:11px;color:#e8b95a;background:rgba(6,13,24,.72);border:1px solid rgba(232,185,90,.35);padding:2px 8px;border-radius:5px;white-space:nowrap;display:none}
@media (max-width:760px){#uv-hint{display:none}#uv-top-bar{top:calc(52px + env(safe-area-inset-top));right:calc(10px + env(safe-area-inset-right));left:auto;transform:none;padding:4px 8px;gap:6px}#uv-sector-label{display:none}#uv-bottom-bar{bottom:calc(8px + env(safe-area-inset-bottom));padding:4px 6px;gap:3px;max-width:98vw}#uv-bottom-bar .uv-desktop-only{display:none}}
`;

/**
 * Bottom control bar + hints + touch joystick indicator. Realm/object
 * exploration (sidebar, mini-map, preview) lives in `Sidebar`; this class
 * owns time controls, fast-boost, orbit-line toggle, flight-speed readout,
 * and the Solar System frame-toggle button wiring.
 */
export class HUD {
  private readonly root: HTMLDivElement;
  private readonly styleEl: HTMLStyleElement;
  private readonly world: WorldManager;
  private readonly nav: Navigation;
  private readonly opts: HudOptions;
  private readonly sidebar: Sidebar;
  private orbitLinesOn = false;
  private fastBoostOn = false;
  private gridOn = false;
  private eclipticOn = false;
  private constOn = false;
  private bordersOn = false;
  private xrayOn = false;
  private galaxyImagOn = false;
  private clockTimer: number | null = null;
  private crosshairTick = 0;

  constructor(world: WorldManager, nav: Navigation, opts: HudOptions) {
    this.world = world;
    this.nav = nav;
    this.opts = opts;

    this.styleEl = document.createElement('style');
    this.styleEl.id = 'uv-hud-style';
    this.styleEl.textContent = HUD_CSS;
    document.head.appendChild(this.styleEl);

    this.root = document.createElement('div');
    this.root.id = 'uv-hud';
    this.root.innerHTML = `
      <div class="uv-hud-glass" id="uv-top-bar">
        <span id="uv-sector-label">Deep-Space Observatory · Solar System (Orion Spur)</span>
        <span id="uv-clock-readout">DAY 0.00 · 1×</span>
      </div>
      <div id="uv-gal-imag-banner">IMAGINARY GALAXY VIEW</div>
      <div class="uv-hud-glass" id="uv-bottom-bar">
        <button class="uv-hud-btn" id="uv-pause" type="button" title="Pause/play simulation">❚❚</button>
        <span class="uv-hud-btn" style="pointer-events:none;border:none;background:none">SPEED</span>
        ${SPEED_PRESETS.map((s) => `<button class="uv-hud-btn uv-speed-btn" type="button" data-speed="${s}">${s}×</button>`).join('')}
        <button class="uv-hud-btn uv-desktop-only" id="uv-fast" type="button" title="Fast travel boost (free-flight)">FAST: OFF</button>
        <input class="uv-desktop-only" id="uv-fast-slider" type="range" min="4" max="10" step="1" value="4" title="Boost multiplier (4x-10x)" style="width:76px" />
        <span class="uv-desktop-only" id="uv-fast-label" style="font-family:monospace;font-size:11px;color:#e8b95a;min-width:24px">4×</span>
        <button class="uv-hud-btn" id="uv-orbit-lines" type="button" title="Toggle orbital paths">ORBITS</button>
        <button class="uv-hud-btn uv-layer-btn active" type="button" data-hud-layer="real" title="Real observed cosmos">REAL</button>
        <button class="uv-hud-btn uv-layer-btn" type="button" data-hud-layer="theoretical" title="Theoretical & 2-sun / relativistic objects">THEORY</button>
        <button class="uv-hud-btn uv-layer-btn" type="button" data-hud-layer="imaginary" title="Imaginary & speculative worlds">IMAG</button>
        <button class="uv-hud-btn uv-layer-btn" type="button" data-hud-layer="all" title="Show all cosmos layers">ALL</button>
        <button class="uv-hud-btn uv-desktop-only" id="uv-sky-grid" type="button" title="Toggle RA/Dec celestial grid">GRID</button>
        <button class="uv-hud-btn uv-desktop-only" id="uv-sky-const" type="button" title="Toggle 88 IAU constellations">CONST</button>
        <button class="uv-hud-btn uv-desktop-only" id="uv-sky-borders" type="button" title="Toggle IAU constellation borders">BORDERS</button>
        <button class="uv-hud-btn uv-desktop-only" id="uv-sky-ecliptic" type="button" title="Toggle ecliptic plane ring">ECLIPTIC</button>
        <button class="uv-hud-btn uv-desktop-only" id="uv-xray" type="button" title="Toggle see-through X-ray mode">X-RAY</button>
        <button class="uv-hud-btn uv-desktop-only" id="uv-galaxy-view" type="button" title="Toggle galaxy real / imaginary see-through view">GALAXY: REAL</button>
        <button class="uv-hud-btn uv-desktop-only" id="uv-spd-down" type="button" title="Decrease cruise speed">−</button>
        <span class="uv-desktop-only" id="uv-spd-readout" style="font-family:monospace;font-size:11px;color:#4de8e0;min-width:58px">SPD 24.0</span>
        <button class="uv-hud-btn uv-desktop-only" id="uv-spd-up" type="button" title="Increase cruise speed">+</button>
      </div>
      <div id="uv-hint"></div>
      <div id="uv-joystick"><div id="uv-joystick-knob"></div></div>
      <div id="uv-crosshair" aria-hidden="true"></div>
      <div id="uv-crosshair-label"></div>
    `;
    document.body.appendChild(this.root);

    this.sidebar = new Sidebar(world, nav, {
      onModeChange: (mode) => this.syncHint(mode),
    });
    this.wireControls();
    this.syncHint(nav.getMode());
    this.syncTimeButtons();
    this.syncFrameToggle();
    this.applyWorldCallbacks();
    this.clockTimer = window.setInterval(() => this.syncClock(), 120);
  }

  private q<T extends HTMLElement>(sel: string): T {
    const el = this.root.querySelector<T>(sel);
    if (!el) throw new Error(`HUD element missing: ${sel}`);
    return el;
  }

  private wireControls(): void {
    this.q<HTMLButtonElement>('#uv-pause').addEventListener('click', () => {
      this.world.setPaused(!this.world.isPaused());
    });
    this.root.querySelectorAll<HTMLButtonElement>('.uv-speed-btn').forEach((btn) => {
      btn.addEventListener('click', () => {
        this.world.setTimeScale(Number(btn.dataset.speed));
        if (this.world.isPaused()) this.world.setPaused(false);
      });
    });

    const fastBtn = this.q<HTMLButtonElement>('#uv-fast');
    const slider = this.q<HTMLInputElement>('#uv-fast-slider');
    const applyFast = (): void => {
      const mult = Number(slider.value) || 4;
      this.q('#uv-fast-label').textContent = `${mult}×`;
      this.nav.setFastBoost(this.fastBoostOn, mult);
    };
    fastBtn.addEventListener('click', () => {
      this.fastBoostOn = !this.fastBoostOn;
      fastBtn.textContent = this.fastBoostOn ? 'FAST: ON' : 'FAST: OFF';
      fastBtn.classList.toggle('active', this.fastBoostOn);
      applyFast();
    });
    slider.addEventListener('input', applyFast);

    this.q<HTMLButtonElement>('#uv-orbit-lines').addEventListener('click', () => {
      this.orbitLinesOn = !this.orbitLinesOn;
      this.world.setOrbitLinesVisible(this.orbitLinesOn);
      this.q<HTMLButtonElement>('#uv-orbit-lines').classList.toggle('active', this.orbitLinesOn);
    });
    this.root.querySelectorAll<HTMLButtonElement>('[data-hud-layer]').forEach((btn) => {
      btn.addEventListener('click', () => {
        const mode = btn.dataset.hudLayer as 'real' | 'theoretical' | 'imaginary' | 'all';
        this.world.setLayerFilter(mode);
        this.syncHudLayers();
        this.sidebar.refresh();
      });
    });
    this.q<HTMLButtonElement>('#uv-sky-grid').addEventListener('click', () => {
      this.gridOn = !this.gridOn;
      this.world.deepSpace.setToggle('grid', this.gridOn);
      this.q<HTMLButtonElement>('#uv-sky-grid').classList.toggle('active', this.gridOn);
    });
    this.q<HTMLButtonElement>('#uv-sky-const').addEventListener('click', () => {
      this.constOn = !this.constOn;
      this.world.deepSpace.setToggle('constellations', this.constOn);
      this.q<HTMLButtonElement>('#uv-sky-const').classList.toggle('active', this.constOn);
    });
    this.q<HTMLButtonElement>('#uv-sky-borders').addEventListener('click', () => {
      this.bordersOn = !this.bordersOn;
      this.world.deepSpace.setToggle('borders', this.bordersOn);
      this.q<HTMLButtonElement>('#uv-sky-borders').classList.toggle('active', this.bordersOn);
    });
    this.q<HTMLButtonElement>('#uv-sky-ecliptic').addEventListener('click', () => {
      this.eclipticOn = !this.eclipticOn;
      this.world.deepSpace.setToggle('ecliptic', this.eclipticOn);
      this.q<HTMLButtonElement>('#uv-sky-ecliptic').classList.toggle('active', this.eclipticOn);
    });
    this.q<HTMLButtonElement>('#uv-xray').addEventListener('click', () => {
      this.xrayOn = !this.xrayOn;
      this.world.setXrayMode(this.xrayOn);
      this.q<HTMLButtonElement>('#uv-xray').classList.toggle('active', this.xrayOn);
    });
    this.q<HTMLButtonElement>('#uv-galaxy-view').addEventListener('click', () => {
      this.galaxyImagOn = !this.galaxyImagOn;
      this.world.setGalaxyImaginaryMode(this.galaxyImagOn);
      const btn = this.q<HTMLButtonElement>('#uv-galaxy-view');
      btn.textContent = this.galaxyImagOn ? 'GALAXY: IMAG' : 'GALAXY: REAL';
      btn.classList.toggle('active', this.galaxyImagOn);
      this.q('#uv-gal-imag-banner').style.display = this.galaxyImagOn ? 'block' : 'none';
    });

    // Legacy handler factors: down ×0.4, up ×2.5 (lines 23453–23454).
    this.q<HTMLButtonElement>('#uv-spd-down').addEventListener('click', () => {
      this.nav.setMoveSpeed(this.nav.moveSpeed * 0.4);
      this.syncSpeedReadout();
    });
    this.q<HTMLButtonElement>('#uv-spd-up').addEventListener('click', () => {
      this.nav.setMoveSpeed(this.nav.moveSpeed * 2.5);
      this.syncSpeedReadout();
    });

    const frameToggle = document.getElementById('frame-toggle');
    frameToggle?.addEventListener('click', () => {
      this.opts.onToggleFrame();
      this.syncFrameToggle();
    });
  }

  private applyWorldCallbacks(): void {
    this.world.onActiveChange = (id) => {
      this.opts.onRealmSwitch?.(id);
      this.sidebar.refresh();
      this.syncFrameToggle();
      const frameToggle = document.getElementById('frame-toggle');
      if (frameToggle instanceof HTMLElement) {
        frameToggle.style.display = id === 'solar-system' ? '' : 'none';
      }
    };
    this.world.onSelection = (info) => this.sidebar.showPreview(info);
    this.world.onTimeChange = () => { this.syncTimeButtons(); this.syncClock(); };
    this.world.onSectorLabelChange = (label) => { this.q('#uv-sector-label').textContent = label; };
    this.world.onLayersChange = () => { this.syncHudLayers(); this.sidebar.refresh(); };
    this.nav.onJoystick = (x, y, active) => {
      const joy = this.q<HTMLDivElement>('#uv-joystick');
      const show = active && this.nav.getMode() === 'free-flight';
      joy.style.display = show ? 'block' : 'none';
      const knob = this.q<HTMLDivElement>('#uv-joystick-knob');
      knob.style.transform = `translate(${x * 26}px, ${-y * 26}px)`;
    };
  }

  private syncHint(mode: NavigationMode): void {
    this.q('#uv-crosshair').style.display = mode === 'free-flight' ? 'block' : 'none';
    if (mode !== 'free-flight') this.q('#uv-crosshair-label').style.display = 'none';
    this.q('#uv-hint').textContent =
      mode === 'orbit'
        ? 'Drag orbit · wheel/pinch zoom · tap a planet or star to focus'
        : 'FREE-FLIGHT: + crosshair aims flight · WASD move · drag mouse to steer · wheel = speed · cursor stays free';
  }

  private syncHudLayers(): void {
    const f = this.world.getLayerFilter();
    this.root.querySelectorAll<HTMLButtonElement>('[data-hud-layer]').forEach((btn) => {
      btn.classList.toggle('active', btn.dataset.hudLayer === f);
    });
  }

  private syncTimeButtons(): void {
    const paused = this.world.isPaused();
    this.q<HTMLButtonElement>('#uv-pause').textContent = paused ? '▶' : '❚❚';
    this.q<HTMLButtonElement>('#uv-pause').classList.toggle('active', paused);
    const scale = this.world.getTimeScale();
    this.root.querySelectorAll<HTMLButtonElement>('.uv-speed-btn').forEach((btn) => {
      btn.classList.toggle('active', !paused && Number(btn.dataset.speed) === scale);
    });
  }

  private syncClock(): void {
    const days = this.world.getSimDays();
    const state = this.world.isPaused() ? 'PAUSED' : 'RUNNING';
    this.q('#uv-clock-readout').textContent = `DAY ${days.toFixed(2)} · ${state} · ${this.world.getTimeScale()}×`;
    if (this.nav.getMode() === 'free-flight' && (this.crosshairTick++ & 1) === 0) {
      const hit = this.world.raycastNdc(0, 0);
      this.q('#uv-crosshair').classList.toggle('target', Boolean(hit));
      const lbl = this.q('#uv-crosshair-label');
      lbl.style.display = hit ? 'block' : 'none';
      if (hit) lbl.textContent = `${hit.name} · Click to inspect`;
    }
  }

  private syncSpeedReadout(): void {
    const s = this.nav.moveSpeed;
    this.q('#uv-spd-readout').textContent = `SPD ${s >= 1000 ? `${(s / 1000).toFixed(1)}k` : s.toFixed(1)}`;
  }

  private syncFrameToggle(): void {
    const frameToggle = document.getElementById('frame-toggle');
    if (!(frameToggle instanceof HTMLButtonElement)) return;
    const galactic = this.opts.isGalactic();
    frameToggle.textContent = galactic ? 'Heliocentric' : 'Galactic Helix';
    frameToggle.setAttribute('aria-pressed', String(galactic));
    frameToggle.classList.toggle('active', galactic);
  }

  dispose(): void {
    if (this.clockTimer !== null) window.clearInterval(this.clockTimer);
    this.clockTimer = null;
    this.sidebar.dispose();
    if (this.world.onSelection) this.world.onSelection = null;
    if (this.world.onActiveChange) this.world.onActiveChange = null;
    if (this.world.onTimeChange) this.world.onTimeChange = null;
    if (this.world.onSectorLabelChange) this.world.onSectorLabelChange = null;
    if (this.world.onLayersChange) this.world.onLayersChange = null;
    this.nav.onJoystick = null;
    this.root.remove();
    this.styleEl.remove();
  }
}
