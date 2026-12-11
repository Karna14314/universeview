import type { WorldManager } from '../core/WorldManager';
import type { SelectableInfo } from '../universes/types';
import { formatDist } from './Minimap';

const INSPECTOR_CSS = `
#uv-inspector{position:fixed;right:calc(14px + env(safe-area-inset-right));top:calc(56px + env(safe-area-inset-top));z-index:40;width:min(308px,86vw);max-height:calc(100dvh - 160px);overflow-y:auto;padding:12px 14px;display:flex;flex-direction:column;gap:8px;background:rgba(6,13,24,.84);border:1px solid rgba(77,232,224,.22);border-radius:10px;box-shadow:0 8px 32px rgba(0,0,0,.52);backdrop-filter:blur(12px);color:#e6f2f5;font-family:system-ui,-apple-system,'Segoe UI',sans-serif}
#uv-inspector[hidden]{display:none}
#uv-insp-head{display:flex;justify-content:space-between;align-items:flex-start;gap:8px}
#uv-insp-title{font-size:15px;font-weight:600;color:#4de8e0}
#uv-insp-type{font-size:10.5px;letter-spacing:.12em;text-transform:uppercase;color:#8b6cff}
#uv-insp-badge{display:inline-block;align-self:flex-start;font-size:9.5px;padding:2px 7px;border-radius:4px;background:rgba(139,108,255,.18);border:1px solid rgba(139,108,255,.4);color:#d8c8ff}
#uv-insp-coords{font-family:Consolas,monospace;font-size:10.5px;color:#e8b95a}
#uv-insp-dist{font-family:Consolas,monospace;font-size:10.5px;color:#67e8f9}
#uv-insp-desc{font-size:12.5px;line-height:1.5;color:rgba(206,228,235,.88)}
#uv-insp-facts{list-style:none;display:flex;flex-direction:column;gap:4px;border-top:1px solid rgba(77,232,224,.16);padding-top:8px;margin:0}
#uv-insp-facts li{font-size:11.5px;color:rgba(206,228,235,.82);padding-left:9px;border-left:2px solid #1fa8b8}
#uv-insp-views{display:flex;gap:4px;flex-wrap:wrap}
#uv-insp-actions{display:flex;gap:6px;flex-wrap:wrap;padding-top:4px}
`;

/**
 * Right-side Object Inspector popup (replaces the buried bottom preview
 * in the left sidebar; mirrors legacy `#abyssal-right-panel`).
 */
export class Inspector {
  private readonly root: HTMLElement;
  private readonly styleEl: HTMLStyleElement;
  private readonly world: WorldManager;
  private current: SelectableInfo | null = null;
  private timer: number | null = null;

  constructor(world: WorldManager) {
    this.world = world;
    this.styleEl = document.createElement('style');
    this.styleEl.id = 'uv-inspector-style';
    this.styleEl.textContent = INSPECTOR_CSS;
    document.head.appendChild(this.styleEl);

    this.root = document.createElement('aside');
    this.root.id = 'uv-inspector';
    this.root.hidden = true;
    this.root.innerHTML = `
      <div id="uv-insp-head">
        <div>
          <div id="uv-insp-title"></div>
          <div id="uv-insp-type"></div>
        </div>
        <button class="uv-sbtn" id="uv-insp-close" type="button" title="Close details">×</button>
      </div>
      <span id="uv-insp-badge"></span>
      <div id="uv-insp-coords"></div>
      <div id="uv-insp-dist"></div>
      <div id="uv-insp-desc"></div>
      <ul id="uv-insp-facts"></ul>
      <div id="uv-insp-views"></div>
      <div id="uv-insp-actions">
        <button class="uv-sbtn active" id="uv-insp-go" type="button">GO ▸ Warp</button>
        <button class="uv-sbtn" id="uv-insp-focus" type="button">◎ Close-Up</button>
        <button class="uv-sbtn" id="uv-insp-reset" type="button">Reset View</button>
      </div>
    `;
    document.body.appendChild(this.root);

    this.q<HTMLButtonElement>('#uv-insp-close').addEventListener('click', () => this.world.clearSelection());
    this.q<HTMLButtonElement>('#uv-insp-go').addEventListener('click', () => {
      if (this.current) this.world.travelTo(this.current);
    });
    this.q<HTMLButtonElement>('#uv-insp-focus').addEventListener('click', () => this.world.focusSelected());
    this.q<HTMLButtonElement>('#uv-insp-reset').addEventListener('click', () => {
      this.world.resetView();
      this.world.clearSelection();
    });

    this.timer = window.setInterval(() => this.syncLiveCoords(), 250);
  }

  private q<T extends HTMLElement>(sel: string): T {
    const el = this.root.querySelector<T>(sel);
    if (!el) throw new Error(`Inspector element missing: ${sel}`);
    return el;
  }

  show(info: SelectableInfo | null): void {
    this.current = info;
    if (!info) {
      this.root.hidden = true;
      return;
    }
    this.root.hidden = false;
    this.q('#uv-insp-title').textContent = info.name;
    this.q('#uv-insp-type').textContent = `${info.type}${info.system ? ` · ${info.system}` : ''}`;
    this.q('#uv-insp-badge').textContent = `${info.credibility ?? 'Observed'} · ${(info.layer ?? 'real').toUpperCase()}`;
    this.q('#uv-insp-desc').textContent = info.description;

    const facts = this.q<HTMLUListElement>('#uv-insp-facts');
    facts.replaceChildren();
    for (const f of info.facts) {
      const li = document.createElement('li');
      li.textContent = f;
      facts.appendChild(li);
    }

    const viewsEl = this.q<HTMLDivElement>('#uv-insp-views');
    viewsEl.replaceChildren();
    if (info.views?.length) {
      for (const v of info.views) {
        const btn = document.createElement('button');
        btn.type = 'button';
        btn.className = 'uv-sbtn';
        btn.style.cssText = 'font-size:10px;padding:3px 7px';
        btn.textContent = v.label;
        btn.addEventListener('click', () => {
          this.world.travelTo({ ...info, viewDistance: v.dist, viewOffset: v.offset });
        });
        viewsEl.appendChild(btn);
      }
    }
    this.syncLiveCoords();
  }

  private syncLiveCoords(): void {
    if (!this.current || this.root.hidden) return;
    const fo = this.world.floatingOrigin;
    const pos = fo.getObjectCanonicalPos(this.current.focusObject, this.current.localOffset, this.current.canonical);
    const cam = fo.getCameraCanonicalPos();
    const d = Math.hypot(pos.x - cam.x, pos.y - cam.y, pos.z - cam.z);
    this.q('#uv-insp-coords').textContent = `UNIVERSE XYZ (${pos.x.toFixed(0)}, ${pos.y.toFixed(0)}, ${pos.z.toFixed(0)})`;
    this.q('#uv-insp-dist').textContent = `DISTANCE: ${formatDist(d)}`;
  }

  dispose(): void {
    if (this.timer !== null) window.clearInterval(this.timer);
    this.timer = null;
    this.root.remove();
    this.styleEl.remove();
  }
}
