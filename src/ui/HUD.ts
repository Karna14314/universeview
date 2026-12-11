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
@media (max-width:760px){#uv-hint{display:none}#uv-top-bar{top:calc(52px + env(safe-area-inset-top));left:calc(14px + env(safe-area-inset-left));transform:none;max-width:92vw;white-space:normal}}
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
  private orbitLinesOn = true;
  private fastBoostOn = false;
  private gridOn = false;
  private eclipticOn = false;
  private xrayOn = false;
  private galaxyImagOn = false;
  private clockTimer: number | null = null;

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
        <button class="uv-hud-btn" id="uv-fast" type="button" title="Fast travel boost (free-flight)">FAST: OFF</button>
        <input id="uv-fast-slider" type="range" min="4" max="10" step="1" value="4" title="Boost multiplier (4x-10x)" style="width:76px" />
        <span id="uv-fast-label" style="font-family:monospace;font-size:11px;color:#e8b95a;min-width:24px">4×</span>
        <button class="uv-hud-btn active" id="uv-orbit-lines" type="button" title="Toggle orbit lines">ORBITS</button>
        <button class="uv-hud-btn" id="uv-sky-grid" type="button" title="Toggle RA/Dec celestial grid">GRID</button>
        <button class="uv-hud-btn" id="uv-sky-ecliptic" type="button" title="Toggle ecliptic plane ring">ECLIPTIC</button>
        <button class="uv-hud-btn" id="uv-xray" type="button" title="Toggle see-through X-ray mode">X-RAY</button>
        <button class="uv-hud-btn" id="uv-galaxy-view" type="button" title="Toggle galaxy real / imaginary see-through view">GALAXY: REAL</button>
        <button class="uv-hud-btn" id="uv-spd-down" type="button" title="Decrease cruise speed">−</button>
        <span id="uv-spd-readout" style="font-family:monospace;font-size:11px;color:#4de8e0;min-width:58px">SPD 24.0</span>
        <button class="uv-hud-btn" id="uv-spd-up" type="button" title="Increase cruise speed">+</button>
      </div>
      <div id="uv-hint"></div>
      <div id="uv-joystick"><div id="uv-joystick-knob"></div></div>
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
      btn.addEventListener('click', () => this.world.setTimeScale(Number(btn.dataset.speed)));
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
    this.q<HTMLButtonElement>('#uv-sky-grid').addEventListener('click', () => {
      this.gridOn = !this.gridOn;
      this.world.deepSpace.setToggle('grid', this.gridOn);
      this.q<HTMLButtonElement>('#uv-sky-grid').classList.toggle('active', this.gridOn);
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
    this.world.onLayersChange = () => this.sidebar.refresh();
    this.nav.onJoystick = (x, y, active) => {
      const joy = this.q<HTMLDivElement>('#uv-joystick');
      const show = active && this.nav.getMode() === 'free-flight';
      joy.style.display = show ? 'block' : 'none';
      const knob = this.q<HTMLDivElement>('#uv-joystick-knob');
      knob.style.transform = `translate(${x * 26}px, ${-y * 26}px)`;
    };
  }

  private syncHint(mode: NavigationMode): void {
    this.q('#uv-hint').textContent =
      mode === 'orbit'
        ? 'Drag orbit · wheel/pinch zoom · tap a planet or star to focus'
        : 'FREE-FLIGHT: WASD thrust · Space/C up/down · Shift boost · wheel = speed · drag/left-stick on touch · click canvas for pointer-lock mouse-look';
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
