import type { Navigation, NavigationMode } from '../core/Navigation';
import type { WorldManager } from '../core/WorldManager';
import type { SelectableInfo, UniverseLayer } from '../universes/types';
import { Minimap } from './Minimap';
import type { MapScale } from './Minimap';
import { Inspector } from './Inspector';

export interface SidebarOptions {
  onModeChange?: (mode: NavigationMode) => void;
}

const SIDEBAR_CSS = `
#uv-sidebar-toggle{position:fixed;top:calc(14px + env(safe-area-inset-top));left:calc(14px + env(safe-area-inset-left));z-index:41}
#uv-sidebar{position:fixed;left:calc(14px + env(safe-area-inset-left));top:calc(56px + env(safe-area-inset-top));z-index:40;width:min(302px,86vw);max-height:calc(100dvh - 180px);overflow-y:auto;padding:10px 12px;display:flex;flex-direction:column;gap:10px}
#uv-sidebar[hidden]{display:none}
.uv-sbtn{background:rgba(77,232,224,.08);border:1px solid rgba(77,232,224,.22);color:#e6f2f5;font-family:Consolas,monospace;font-size:11px;padding:5px 9px;border-radius:6px;cursor:pointer;white-space:nowrap}
.uv-sbtn:hover{background:rgba(77,232,224,.18)}
.uv-sbtn.active{background:rgba(77,232,224,.26);color:#4de8e0;border-color:rgba(77,232,224,.55)}
.uv-side-glass{background:rgba(6,13,24,.78);border:1px solid rgba(77,232,224,.16);border-radius:10px;box-shadow:0 8px 32px rgba(0,0,0,.48);backdrop-filter:blur(12px);color:#e6f2f5;font-family:system-ui,-apple-system,'Segoe UI',sans-serif}
.uv-side-title{font-size:11px;font-weight:600;letter-spacing:.16em;text-transform:uppercase;color:#4de8e0}
.uv-side-row{display:flex;gap:4px;flex-wrap:wrap}
#uv-realm-select{width:100%;padding:6px 8px;font-size:12px;border-radius:6px;border:1px solid rgba(77,232,224,.3);background:rgba(2,5,12,.88);color:#e6f2f5}
#uv-obj-search{width:100%;padding:6px 8px;font-size:12px;border-radius:6px;border:1px solid rgba(77,232,224,.22);background:rgba(2,5,12,.85);color:#e6f2f5}
#uv-obj-list{display:flex;flex-direction:column;gap:3px;max-height:190px;overflow-y:auto}
.uv-cat-row{display:flex;flex-wrap:wrap;gap:3px;margin:4px 0}
.uv-cat-pill{font-size:9.5px;padding:2px 6px;border-radius:999px;border:1px solid rgba(77,232,224,.18);background:rgba(77,232,224,.05);color:rgba(206,228,235,.78);cursor:pointer}
.uv-cat-pill.active{background:rgba(77,232,224,.22);border-color:#4de8e0;color:#4de8e0}
.uv-obj-item{text-align:left;padding:6px 9px;border-radius:6px;border:1px solid rgba(77,232,224,.14);background:rgba(77,232,224,.05);color:#e6f2f5;cursor:pointer;font-size:12px}
.uv-obj-item:hover{background:rgba(77,232,224,.15)}
.uv-obj-item.active{background:rgba(77,232,224,.24);border-color:rgba(77,232,224,.6)}
.uv-obj-type{display:block;font-size:10px;color:rgba(206,228,235,.6);letter-spacing:.06em}
#uv-minimap{width:100%;height:150px;border-radius:8px;border:1px solid rgba(77,232,224,.22);background:rgba(2,5,12,.88);cursor:pointer}
#uv-preview{border-top:1px solid rgba(77,232,224,.18);padding-top:9px}
#uv-preview[hidden]{display:none}
#uv-preview-title{font-size:15px;font-weight:600;color:#4de8e0}
#uv-preview-type{font-size:10.5px;letter-spacing:.13em;text-transform:uppercase;color:#8b6cff;margin:3px 0 6px}
#uv-preview-desc{font-size:12.5px;line-height:1.5;color:rgba(206,228,235,.85);margin-bottom:8px}
#uv-preview-facts{list-style:none;display:flex;flex-direction:column;gap:5px;border-top:1px solid rgba(77,232,224,.16);padding-top:8px;margin:0 0 9px}
#uv-preview-facts li{font-size:11.5px;color:rgba(206,228,235,.8);padding-left:9px;border-left:2px solid #1fa8b8}
#uv-preview-actions{display:flex;gap:6px;flex-wrap:wrap}
#uv-sidebar::-webkit-scrollbar,#uv-obj-list::-webkit-scrollbar{width:5px}
#uv-sidebar::-webkit-scrollbar-thumb,#uv-obj-list::-webkit-scrollbar-thumb{background:rgba(77,232,224,.35);border-radius:3px}
@media (max-width:760px){#uv-minimap-wrap{display:none}#uv-sidebar{max-height:calc(100dvh - 120px)}}
`;

/**
 * Unified left sidebar (replaces the legacy left navigation panel + right
 * inspector split): layer filter, realm switcher, navigation mode, object
 * list with search, selected-object preview with GO travel, and a desktop
 * top-down mini-map (hidden on mobile, where the sidebar is a minimisable
 * slide-over). Clicking anything in the list/map shows its preview; GO (or
 * double-click) warps there at imaginary-light speed.
 */
const CATEGORIES = ['All', 'Galaxies', 'Regions', 'Stars', 'Planets', 'Moons', 'Asteroids', 'Black holes', 'Neutron stars', 'Nebulae', 'Wormholes', 'Megastructures', 'Other discoveries'];

export class Sidebar {
  private readonly root: HTMLDivElement;
  private readonly styleEl: HTMLStyleElement;
  private readonly world: WorldManager;
  private readonly nav: Navigation;
  private readonly opts: SidebarOptions;
  private selected: SelectableInfo | null = null;
  private activeCategory = 'All';
  private showLogOnly = false;
  private habitableOnly = false;
  private readonly discovered = new Set<string>();
  private readonly minimap: Minimap;
  private readonly inspector: Inspector;
  private timer: number | null = null;
  private searchTimer: number | null = null;
  private collapsed = false;

  constructor(world: WorldManager, nav: Navigation, opts: SidebarOptions = {}) {
    this.world = world;
    this.nav = nav;
    this.opts = opts;

    this.styleEl = document.createElement('style');
    this.styleEl.id = 'uv-sidebar-style';
    this.styleEl.textContent = SIDEBAR_CSS;
    document.head.appendChild(this.styleEl);

    this.root = document.createElement('div');
    this.root.id = 'uv-sidebar-root';
    this.root.innerHTML = `
      <button class="uv-sbtn uv-side-glass" id="uv-sidebar-toggle" type="button">☰ Explore</button>
      <div class="uv-side-glass" id="uv-sidebar">
        <div style="display:flex;justify-content:space-between;align-items:center">
          <span class="uv-side-title">Universe Explorer</span>
          <button class="uv-sbtn" id="uv-sidebar-collapse" type="button" title="Minimise panel">−</button>
        </div>
        <div>
          <div class="uv-side-title" style="margin-bottom:5px">Cosmos Layers</div>
          <div class="uv-side-row" id="uv-layer-row">
            <button class="uv-sbtn active" type="button" data-layer="all">ALL</button>
            <button class="uv-sbtn" type="button" data-layer="real">REAL</button>
            <button class="uv-sbtn" type="button" data-layer="theoretical">THEORY</button>
            <button class="uv-sbtn" type="button" data-layer="imaginary">IMAGINARY</button>
          </div>
        </div>
        <div>
          <div class="uv-side-title" style="margin-bottom:5px">Realm / Universe</div>
          <select id="uv-realm-select" aria-label="Realm"></select>
          <div class="uv-side-row" style="margin-top:6px" role="group" aria-label="Navigation mode">
            <button class="uv-sbtn active" id="uv-mode-orbit" type="button">ORBIT</button>
            <button class="uv-sbtn" id="uv-mode-flight" type="button">FREE-FLIGHT</button>
          </div>
        </div>
        <div id="uv-minimap-wrap">
          <div style="display:flex;justify-content:space-between;align-items:center;margin-bottom:5px">
            <span class="uv-side-title">Cosmic Radar</span>
            <button class="uv-sbtn" id="uv-zoom-map" type="button" style="padding:2px 7px;font-size:10px">ZOOM MAP</button>
          </div>
          <div class="uv-side-row" style="margin-bottom:5px">
            <button class="uv-sbtn uv-map-scale" type="button" data-scale="LOCAL" style="flex:1;padding:3px 2px;font-size:10px">LOCAL</button>
            <button class="uv-sbtn uv-map-scale active" type="button" data-scale="STARS" style="flex:1;padding:3px 2px;font-size:10px">STARS</button>
            <button class="uv-sbtn uv-map-scale" type="button" data-scale="GALAXY" style="flex:1;padding:3px 2px;font-size:10px">GALAXY</button>
            <button class="uv-sbtn uv-map-scale" type="button" data-scale="COSMOS" style="flex:1;padding:3px 2px;font-size:10px">COSMOS</button>
          </div>
          <canvas id="uv-minimap" width="276" height="190"></canvas>
        </div>
        <div>
          <div style="display:flex;justify-content:space-between;align-items:center;margin-bottom:5px">
            <span class="uv-side-title">Cosmic Atlas</span>
            <span id="uv-disc-count" style="font-size:10px;color:#e8b95a">0 LOGGED</span>
          </div>
          <div class="uv-side-row" style="margin-bottom:5px">
            <button class="uv-sbtn active" id="uv-tab-all" type="button" style="flex:1;padding:3px 6px;font-size:10.5px">Catalogue</button>
            <button class="uv-sbtn" id="uv-tab-log" type="button" style="flex:1;padding:3px 6px;font-size:10.5px">Discovery Log</button>
          </div>
          <input id="uv-obj-search" type="search" placeholder="Search name, type, galaxy…" aria-label="Search objects" />
          <label style="display:flex;align-items:center;gap:6px;font-size:10.5px;color:rgba(206,228,235,.75);margin:4px 0">
            <input type="checkbox" id="uv-hab-only" /> Habitable only
          </label>
          <div class="uv-cat-row" id="uv-cat-row"></div>
          <div id="uv-obj-list" style="margin-top:4px"></div>
        </div>
      </div>
    `;
    document.body.appendChild(this.root);

    this.minimap = new Minimap(this.q<HTMLCanvasElement>('#uv-minimap'), world, nav);
    this.inspector = new Inspector(world);
    this.wire();
    this.nav.onModeChange = (mode) => {
      this.q<HTMLButtonElement>('#uv-mode-orbit').classList.toggle('active', mode === 'orbit');
      this.q<HTMLButtonElement>('#uv-mode-flight').classList.toggle('active', mode === 'free-flight');
      if (mode === 'free-flight') {
        this.setCollapsed(true);
        this.inspector.show(null);
      }
      this.opts.onModeChange?.(mode);
    };
    this.nav.onModeChange(this.nav.getMode());

    const startCollapsed = window.matchMedia('(max-width: 760px)').matches;
    if (startCollapsed) this.setCollapsed(true);
    this.refresh();
    this.timer = window.setInterval(() => this.drawMinimap(), 250);
  }

  private q<T extends HTMLElement>(sel: string): T {
    const el = this.root.querySelector<T>(sel);
    if (!el) throw new Error(`Sidebar element missing: ${sel}`);
    return el;
  }

  private wire(): void {
    this.q<HTMLButtonElement>('#uv-sidebar-toggle').addEventListener('click', () => {
      this.setCollapsed(!this.collapsed);
    });
    this.q<HTMLButtonElement>('#uv-sidebar-collapse').addEventListener('click', () => this.setCollapsed(true));

    this.root.querySelectorAll<HTMLButtonElement>('#uv-layer-row [data-layer]').forEach((btn) => {
      btn.addEventListener('click', () => {
        const mode = btn.dataset.layer as UniverseLayer | 'all';
        this.world.setLayerFilter(mode);
        this.refresh();
      });
    });

    this.q<HTMLSelectElement>('#uv-realm-select').addEventListener('change', (e) => {
      const id = (e.target as HTMLSelectElement).value;
      if (id) this.world.switchTo(id);
    });
    this.q<HTMLButtonElement>('#uv-mode-orbit').addEventListener('click', () => this.nav.setMode('orbit'));
    this.q<HTMLButtonElement>('#uv-mode-flight').addEventListener('click', () => this.nav.setMode('free-flight'));

    this.q<HTMLInputElement>('#uv-obj-search').addEventListener('input', () => {
      if (this.searchTimer !== null) window.clearTimeout(this.searchTimer);
      this.searchTimer = window.setTimeout(() => {
        this.searchTimer = null;
        this.refreshObjectList();
      }, 90);
    });
    this.q<HTMLInputElement>('#uv-hab-only').addEventListener('change', (e) => {
      this.habitableOnly = (e.target as HTMLInputElement).checked;
      this.refreshObjectList();
    });
    this.q<HTMLButtonElement>('#uv-tab-all').addEventListener('click', () => {
      this.showLogOnly = false;
      this.q('#uv-tab-all').classList.add('active');
      this.q('#uv-tab-log').classList.remove('active');
      this.refreshObjectList();
    });
    this.q<HTMLButtonElement>('#uv-tab-log').addEventListener('click', () => {
      this.showLogOnly = true;
      this.q('#uv-tab-log').classList.add('active');
      this.q('#uv-tab-all').classList.remove('active');
      this.refreshObjectList();
    });
    const catRow = this.q<HTMLDivElement>('#uv-cat-row');
    for (const cat of CATEGORIES) {
      const pill = document.createElement('button');
      pill.type = 'button';
      pill.className = `uv-cat-pill${cat === 'All' ? ' active' : ''}`;
      pill.textContent = cat;
      pill.addEventListener('click', () => {
        this.activeCategory = cat;
        catRow.querySelectorAll('.uv-cat-pill').forEach((b) => b.classList.toggle('active', b === pill));
        this.refreshObjectList();
      });
      catRow.appendChild(pill);
    }

    this.root.querySelectorAll<HTMLButtonElement>('.uv-map-scale').forEach((btn) => {
      btn.addEventListener('click', () => {
        this.minimap.setScale(btn.dataset.scale as MapScale);
        this.root.querySelectorAll<HTMLButtonElement>('.uv-map-scale').forEach((b) => b.classList.toggle('active', b === btn));
        this.drawMinimap();
      });
    });
    this.q<HTMLButtonElement>('#uv-zoom-map').addEventListener('click', () => {
      const zoomed = this.minimap.toggleZoomMap();
      const btn = this.q<HTMLButtonElement>('#uv-zoom-map');
      btn.textContent = zoomed ? 'LOCAL VIEW' : 'ZOOM MAP';
      btn.classList.toggle('active', zoomed);
      this.drawMinimap();
    });
  }

  private setCollapsed(collapsed: boolean): void {
    this.collapsed = collapsed;
    this.q<HTMLDivElement>('#uv-sidebar').hidden = collapsed;
    this.q<HTMLButtonElement>('#uv-sidebar-collapse').textContent = collapsed ? '+' : '−';
    if (!collapsed) {
      this.refresh();
      this.drawMinimap();
    }
  }

  /** Rebuild realm options + object list for the active realm / layer filter. */
  refresh(): void {
    const filter = this.world.getLayerFilter();
    this.root.querySelectorAll<HTMLButtonElement>('#uv-layer-row [data-layer]').forEach((btn) => {
      btn.classList.toggle('active', btn.dataset.layer === filter);
    });
    const select = this.q<HTMLSelectElement>('#uv-realm-select');
    const activeId = this.world.getActiveId();
    select.replaceChildren();
    for (const universe of this.world.list()) {
      const layers = universe.layers ?? ['real'];
      if (filter !== 'all' && !layers.includes(filter)) continue;
      const opt = document.createElement('option');
      opt.value = universe.id;
      opt.textContent = universe.name;
      if (universe.id === activeId) opt.selected = true;
      select.appendChild(opt);
    }
    this.refreshObjectList();
  }

  private refreshObjectList(): void {
    const query = this.q<HTMLInputElement>('#uv-obj-search').value.trim().toLowerCase();
    const filter = this.world.getLayerFilter();
    const list = this.q<HTMLDivElement>('#uv-obj-list');
    const frag = document.createDocumentFragment();
    let totalMatched = 0;
    let rendered = 0;
    const MAX_RENDER = 80;
    for (const info of this.world.getSelectables()) {
      const key = info.id ?? info.name;
      if (filter !== 'all' && info.layer !== filter) continue;
      if (this.showLogOnly && !this.discovered.has(key)) continue;
      if (this.habitableOnly && !info.habitable) continue;
      if (this.activeCategory !== 'All' && info.category !== this.activeCategory) continue;
      if (query && !`${info.name} ${info.type} ${info.system ?? ''} ${info.galaxy ?? ''}`.toLowerCase().includes(query)) continue;
      totalMatched++;
      if (rendered >= MAX_RENDER) continue;
      rendered++;
      const btn = document.createElement('button');
      btn.type = 'button';
      btn.className = 'uv-obj-item';
      btn.dataset.objName = info.name;
      btn.classList.toggle('active', this.selected?.name === info.name);
      const isDisc = this.discovered.has(key);
      const title = document.createElement('span');
      title.textContent = `${isDisc ? '★ ' : ''}${info.name}`;
      const type = document.createElement('span');
      type.className = 'uv-obj-type';
      type.textContent = `${info.type} · ${(info.layer ?? 'real').toUpperCase()}`;
      btn.append(title, type);
      btn.addEventListener('click', () => this.world.previewSelection(info));
      btn.addEventListener('dblclick', () => this.world.travelTo(info));
      frag.appendChild(btn);
    }
    if (totalMatched > MAX_RENDER) {
      const more = document.createElement('div');
      more.style.cssText = 'font-size:10.5px;color:rgba(77,232,224,.7);padding:4px 2px';
      more.textContent = `Showing ${MAX_RENDER} of ${totalMatched} — search to narrow`;
      frag.appendChild(more);
    } else if (totalMatched === 0) {
      const empty = document.createElement('div');
      empty.style.cssText = 'font-size:11.5px;color:rgba(206,228,235,.6)';
      empty.textContent = 'No objects in this layer.';
      frag.appendChild(empty);
    }
    list.replaceChildren(frag);
  }

  /** Show selected-object details in the right-side Inspector popup. */
  showPreview(info: SelectableInfo | null): void {
    this.selected = info;
    if (info) {
      this.discovered.add(info.id ?? info.name);
      this.q('#uv-disc-count').textContent = `${this.discovered.size} LOGGED`;
    }
    this.inspector.show(info);
    this.refreshObjectList();
    this.drawMinimap();
  }

  private drawMinimap(): void {
    if (this.collapsed) return;
    if (window.matchMedia('(max-width: 760px)').matches) return;
    const canvas = this.q<HTMLCanvasElement>('#uv-minimap');
    if (!canvas.offsetParent) return;
    this.minimap.draw(this.world.getSelectables());
  }

  dispose(): void {
    if (this.timer !== null) window.clearInterval(this.timer);
    this.timer = null;
    this.inspector.dispose();
    if (this.nav.onModeChange) this.nav.onModeChange = null;
    this.root.remove();
    this.styleEl.remove();
  }
}
