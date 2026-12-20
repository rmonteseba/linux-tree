import type { TreeModel, TreeNode } from "../lib/tree";
import type { StoryScene } from "../data/stories";
import { ERAS, eraForYear, type EraId } from "../data/eras";

/* -------------------------------------------------------------------------- */
/*  Data                                                                       */
/* -------------------------------------------------------------------------- */

interface Payload {
  tree: TreeModel;
  scenes: StoryScene[];
}

const payloadEl = document.getElementById("tree-data");
if (!payloadEl) throw new Error("Missing tree payload");
const payload = JSON.parse(payloadEl.textContent ?? "{}") as Payload;
const tree = payload.tree;
const scenes = payload.scenes;
const byId = new Map(tree.nodes.map((node) => [node.id, node]));
const eraById = new Map(ERAS.map((era) => [era.id, era]));

/* -------------------------------------------------------------------------- */
/*  Helpers                                                                    */
/* -------------------------------------------------------------------------- */

const clamp = (value: number, min: number, max: number) =>
  Math.min(max, Math.max(min, value));

const must = <T extends HTMLElement>(id: string): T => {
  const el = document.getElementById(id);
  if (!el) throw new Error(`Missing #${id}`);
  return el as T;
};

const body = document.body;
const stage = must<HTMLElement>("stage");
const world = must<HTMLElement>("world");
const intro = must<HTMLElement>("intro");
const detailEl = must<HTMLElement>("detail");
const detailScroll = must<HTMLElement>("detail-scroll");
const detailClose = must<HTMLButtonElement>("detail-close");
const detailScrim = must<HTMLElement>("detail-scrim");
const hud = must<HTMLElement>("hud");
const storyEl = must<HTMLElement>("story");
const storyClose = must<HTMLButtonElement>("story-close");
const storyOpenBtn = must<HTMLButtonElement>("story-open");
const storyOpenLabel = storyOpenBtn.querySelector<HTMLElement>(".btn__label");
const storyOpenIcon = must<HTMLElement>("story-open-icon");
const journeyLabel = must<HTMLElement>("journey-label");
const zoomReadout = must<HTMLElement>("zoom-readout");
const zoomInBtn = must<HTMLButtonElement>("zoom-in");
const zoomOutBtn = must<HTMLButtonElement>("zoom-out");
const minimapFrame = must<HTMLElement>("minimap-frame");
const minimapView = must<HTMLElement>("minimap-view");
const ambientA = must<HTMLElement>("ambient-a");
const ambientB = must<HTMLElement>("ambient-b");
const searchDialog = must<HTMLDialogElement>("search");
const searchInput = must<HTMLInputElement>("search-input");
const searchMeta = must<HTMLElement>("search-meta");
const searchResults = must<HTMLElement>("search-results");
const toastEl = must<HTMLElement>("toast");

const nodeEls = Array.from(document.querySelectorAll<HTMLButtonElement>(".node"));
const edgeEls = Array.from(document.querySelectorAll<SVGPathElement>(".edge"));
const nodeElById = new Map(nodeEls.map((el) => [el.dataset.id ?? "", el]));
const journeyChip = must<HTMLElement>("journey-chip");

const arrowRightSvg =
  '<svg xmlns="http://www.w3.org/2000/svg" width="15" height="15" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.7" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M5 12h14"/><path d="m13 6 6 6-6 6"/></svg>';
const playIconSvg =
  '<svg xmlns="http://www.w3.org/2000/svg" width="13" height="13" viewBox="0 0 24 24" aria-hidden="true"><path d="M8 5.5 18 12 8 18.5z" fill="currentColor"/></svg>';
const closeIconSvg =
  '<svg xmlns="http://www.w3.org/2000/svg" width="15" height="15" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.7" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M6 6l12 12M18 6 6 18"/></svg>';

const prefersReduced = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
const easeInOutCubic = (t: number) =>
  t < 0.5 ? 4 * t * t * t : 1 - Math.pow(-2 * t + 2, 3) / 2;

const escapeHtml = (value: string) =>
  value.replace(/[&<>"]/g, (char) => {
    switch (char) {
      case "&":
        return "&amp;";
      case "<":
        return "&lt;";
      case ">":
        return "&gt;";
      default:
        return "&quot;";
    }
  });

const normalize = (value: string) =>
  value
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "")
    .toLowerCase();

function collectAncestors(id: string): string[] {
  const result = new Set<string>();
  const queue = [id];
  while (queue.length) {
    const current = byId.get(queue.shift()!);
    if (!current) continue;
    for (const parent of current.parents) {
      if (!result.has(parent.id)) {
        result.add(parent.id);
        queue.push(parent.id);
      }
    }
  }
  return [...result];
}

function collectDescendants(id: string): string[] {
  const result = new Set<string>();
  const queue = [id];
  while (queue.length) {
    const current = byId.get(queue.shift()!);
    if (!current) continue;
    for (const child of current.children) {
      if (!result.has(child)) {
        result.add(child);
        queue.push(child);
      }
    }
  }
  return [...result];
}

/* -------------------------------------------------------------------------- */
/*  State                                                                      */
/* -------------------------------------------------------------------------- */

interface Cam {
  x: number;
  y: number;
  k: number;
}

let vw = window.innerWidth;
let vh = window.innerHeight;
let rafId = 0;
let activeAmbient = 0;
let currentEra: EraId = "e1";
let lastFocusId: string | null = null;

const state = {
  cam: { x: tree.width / 2, y: tree.height / 2, k: 0.6 } as Cam,
  introOpen: true,
  detailOpen: false,
  storyOpen: false,
  storyIndex: 0,
  sceneOverview: false,
  storyCardH: 0,
  activeId: null as string | null,
  minimapDrag: false,
};

// The home view is a panorama, not a root-only fit: all nine lanes are framed
// vertically and the camera shows a readable span of history centered on the
// era with the richest branching. Wide screens anchor 1991 at the left edge.
const HOME_CORE_YEAR = 2006;
const HOME_CORE_X =
  tree.x0 + (HOME_CORE_YEAR - tree.yearStart) * tree.pxPerYear;

/* -------------------------------------------------------------------------- */
/*  Geometry and camera                                                        */
/* -------------------------------------------------------------------------- */

interface SafeRect {
  left: number;
  top: number;
  right: number;
  bottom: number;
  w: number;
  h: number;
  cx: number;
  cy: number;
}

function safeRect(): SafeRect {
  let left = 0;
  let right = vw;
  let top = 0;
  let bottom = vh;

  if (state.introOpen && vw > 960) {
    left = Math.max(left, Math.min(520, vw * 0.38));
  }

  if (state.detailOpen) {
    if (vw > 860) {
      right -= 440;
    } else {
      bottom -= Math.min(vh * 0.72, 640);
    }
  }

  if (state.storyOpen) {
    if (vw > 860) {
      if (state.sceneOverview) {
        bottom -= Math.max(260, state.storyCardH + 34);
      } else {
        left = Math.max(left, 462);
        bottom -= 18;
      }
    } else {
      bottom -= Math.min(state.storyCardH + 22, vh * 0.62);
    }
  }

  top += vw > 860 ? 84 : 72;
  if (!state.storyOpen) bottom -= vw > 860 ? 38 : 30;

  if (bottom - top < 120) bottom = Math.min(vh, top + 120);
  if (right - left < 200) {
    right = Math.min(vw, left + 200);
    if (right - left < 200) left = Math.max(0, right - 200);
  }

  return {
    left,
    top,
    right,
    bottom,
    w: right - left,
    h: bottom - top,
    cx: (left + right) / 2,
    cy: (top + bottom) / 2,
  };
}

// Absolute floor for intentional fits ("Todo", final tour scene, deep focus).
const minZoom = (): number =>
  vw <= 860 ? 0.03 : Math.min(0.16, Math.max(0.04, (vw - 32) / tree.width));

// Manual zooming (wheel, pinch, +/- buttons) stops at the panorama: the point
// where every lane is already framed and further zoom-out would only shrink
// the whole map into a tiny box. "Todo" remains the explicit full-map fit.
const panoramaMinZoom = (): number => {
  const narrow = vw <= 860;
  const freeH = vh - (narrow ? 102 : 122);
  const fitH = freeH / tree.height;
  if (narrow) return clamp(Math.max(fitH, 0.3), 0.3, 0.9);
  return clamp(Math.max(Math.min((vw - 24) / 4330, fitH), 0.26), 0.26, 0.9);
};

const clampCam = (cam: Cam): Cam => ({
  x: clamp(cam.x, 0, tree.width),
  y: clamp(cam.y, 0, tree.height),
  k: clamp(cam.k, minZoom(), 1.65),
});

function applyCamera(): void {
  const rect = safeRect();
  const tx = rect.cx - state.cam.x * state.cam.k;
  const ty = rect.cy - state.cam.y * state.cam.k;
  world.style.transform = `translate3d(${tx.toFixed(2)}px, ${ty.toFixed(2)}px, 0) scale(${state.cam.k.toFixed(5)})`;

  const inv = clamp(0.95 / state.cam.k, 1, 3);
  stage.style.setProperty("--inv", inv.toFixed(3));
  stage.classList.toggle("is-far", state.cam.k < 0.86);
  stage.classList.toggle("is-voyager", state.cam.k < 0.255);
  zoomReadout.textContent = `${Math.round(state.cam.k * 100)}%`;
  zoomOutBtn.disabled = state.cam.k <= panoramaMinZoom() + 0.002;
  zoomInBtn.disabled = state.cam.k >= 1.649;
  updateMinimap();

  if (!state.introOpen && !state.storyOpen) {
    syncEraToCamera();
  }
}

function stopAnim(): void {
  if (rafId) {
    cancelAnimationFrame(rafId);
    rafId = 0;
  }
  // Any deliberate camera move leaves the panorama: lane titles come back.
  stage.classList.remove("is-panorama");
  body.classList.remove("is-panorama");
}

function animateCamera(target: Cam, duration = 750, done?: () => void): void {
  stopAnim();
  const destination = clampCam(target);
  if (duration <= 0 || prefersReduced) {
    state.cam = destination;
    applyCamera();
    done?.();
    return;
  }
  const start = { ...state.cam };
  const startedAt = performance.now();
  const tick = (now: number) => {
    const t = clamp((now - startedAt) / duration, 0, 1);
    const e = easeInOutCubic(t);
    const logK = Math.log(start.k) + (Math.log(destination.k) - Math.log(start.k)) * e;
    state.cam = {
      x: start.x + (destination.x - start.x) * e,
      y: start.y + (destination.y - start.y) * e,
      k: Math.exp(logK),
    };
    applyCamera();
    if (t < 1) {
      rafId = requestAnimationFrame(tick);
    } else {
      rafId = 0;
      state.cam = destination;
      applyCamera();
      done?.();
    }
  };
  rafId = requestAnimationFrame(tick);
}

interface FitOptions {
  duration?: number;
  maxK?: number;
  labelPad?: number;
  pad?: number;
  includeTimeline?: boolean;
  done?: () => void;
}

function computeFit(ids: string[], opts: FitOptions = {}): Cam {
  const all = ids.includes("__all__");
  const nodes = all
    ? tree.nodes
    : ids.map((id) => byId.get(id)).filter((n): n is TreeNode => Boolean(n));
  const labelPad = opts.labelPad ?? 280;
  const pad = opts.pad ?? 32;

  let minX = 0;
  let maxX = tree.width;
  let minY = opts.includeTimeline ? -6 : 0;
  let maxY = tree.height;

  if (!all) {
    minX = Number.POSITIVE_INFINITY;
    maxX = Number.NEGATIVE_INFINITY;
    minY = Number.POSITIVE_INFINITY;
    maxY = Number.NEGATIVE_INFINITY;
    for (const node of nodes) {
      minX = Math.min(minX, node.x - node.r - 28);
      maxX = Math.max(maxX, node.x + node.r + labelPad);
      minY = Math.min(minY, node.y - node.r - 32);
      maxY = Math.max(maxY, node.y + node.r + 32);
    }
    if (!Number.isFinite(minX)) {
      return { x: tree.width / 2, y: tree.height / 2, k: 0.5 };
    }
    if (opts.includeTimeline) {
      minY = Math.min(minY, -6);
    }
  }

  const rect = safeRect();
  const bw = Math.max(maxX - minX, 220);
  const bh = Math.max(maxY - minY, 150);
  const k = clamp(
    Math.min(
      (rect.w - pad * 2) / bw,
      (rect.h - pad * 2) / bh,
      opts.maxK ?? 1.1,
    ),
    minZoom(),
    1.65,
  );
  return clampCam({ x: (minX + maxX) / 2, y: (minY + maxY) / 2, k });
}

function fitNodes(ids: string[], opts: FitOptions = {}): void {
  const target = computeFit(ids, opts);
  animateCamera(target, opts.duration ?? 750, opts.done);
}

function computeHomeView(): Cam {
  const rect = safeRect();
  const narrow = vw <= 860;
  const fitH = rect.h / tree.height;
  const viewWide = 4330;
  const k = narrow
    ? clamp(Math.max(fitH, 0.3, minZoom()), 0.3, 0.9)
    : clamp(Math.max(Math.min((rect.w - 24) / viewWide, fitH), 0.26, minZoom()), 0.26, 0.9);
  const viewW = rect.w / k;
  const viewH = rect.h / k;
  const x = narrow ? HOME_CORE_X : 150 + viewW / 2;
  // If the full height cannot fit at a readable zoom, keep the timeline and
  // upper lanes on screen instead of cropping the top of the panorama.
  const y = viewH >= tree.height - 4 ? tree.height / 2 : viewH / 2;
  return clampCam({ x, y, k });
}

function goHomeView(duration = 750): void {
  animateCamera(computeHomeView(), duration);
  // animateCamera calls stopAnim synchronously, so add the panorama class after.
  stage.classList.add("is-panorama");
  body.classList.add("is-panorama");
}

function zoomAt(clientX: number, clientY: number, desiredK: number): void {
  stopAnim();
  const rect = safeRect();
  // Any manual zoom leaves the "Todo" full-map fit and lands at the panorama
  // floor or closer, so zoom-out can never strand the map in a tiny box.
  const nextK = clamp(desiredK, panoramaMinZoom(), 1.65);
  const wx = state.cam.x + (clientX - rect.cx) / state.cam.k;
  const wy = state.cam.y + (clientY - rect.cy) / state.cam.k;
  state.cam = clampCam({
    x: wx - (clientX - rect.cx) / nextK,
    y: wy - (clientY - rect.cy) / nextK,
    k: nextK,
  });
  applyCamera();
}

function zoomAtCenter(factor: number): void {
  const rect = safeRect();
  zoomAt(rect.cx, rect.cy, state.cam.k * factor);
}

function panByScreen(dx: number, dy: number): void {
  stopAnim();
  state.cam = clampCam({
    x: state.cam.x - dx / state.cam.k,
    y: state.cam.y - dy / state.cam.k,
    k: state.cam.k,
  });
  applyCamera();
}

/* -------------------------------------------------------------------------- */
/*  Era and ambient colour                                                     */
/* -------------------------------------------------------------------------- */

function applyEra(eraId: EraId, label?: string): void {
  const era = eraById.get(eraId) ?? ERAS[0];
  journeyLabel.textContent = label ?? `${era.range} · ${era.name}`;
  journeyChip.classList.remove("is-pulsing");
  // Retrigger the small pulse on the live indicator.
  void journeyChip.offsetWidth;
  journeyChip.classList.add("is-pulsing");

  if (eraId === currentEra) return;

  currentEra = eraId;
  body.dataset.era = era.id;
  body.style.setProperty("--era", era.color);
  body.style.setProperty("--era-rgb", era.rgb);

  activeAmbient = 1 - activeAmbient;
  const incoming = activeAmbient === 0 ? ambientA : ambientB;
  const outgoing = activeAmbient === 0 ? ambientB : ambientA;
  incoming.style.setProperty("--a-rgb", era.rgb);
  incoming.classList.add("is-active");
  outgoing.classList.remove("is-active");
}

function syncEraToCamera(): void {
  const year = clamp(
    tree.yearStart + (state.cam.x - tree.x0) / tree.pxPerYear,
    tree.yearStart,
    tree.yearEnd,
  );
  const era = eraForYear(Math.floor(year));
  if (era.id !== currentEra) {
    applyEra(era.id);
  } else {
    journeyLabel.textContent = `${era.range} · ${era.name}`;
  }
}

/* -------------------------------------------------------------------------- */
/*  Minimap                                                                    */
/* -------------------------------------------------------------------------- */

function buildMinimap(): void {
  minimapFrame.style.aspectRatio = `${tree.width} / ${tree.height}`;
  minimapFrame.querySelectorAll(".mini-dot").forEach((el) => el.remove());
  for (const node of tree.nodes) {
    const dot = document.createElement("span");
    const size = node.family === "root" ? 5 : node.major ? 3.3 : 2.3;
    dot.className = "mini-dot";
    dot.style.left = `${(node.x / tree.width) * 100}%`;
    dot.style.top = `${(node.y / tree.height) * 100}%`;
    dot.style.width = `${size}px`;
    dot.style.height = `${size}px`;
    dot.style.background = node.color;
    minimapFrame.appendChild(dot);
  }
}

function updateMinimap(): void {
  const rect = safeRect();
  const viewW = rect.w / state.cam.k;
  const viewH = rect.h / state.cam.k;
  let left = ((state.cam.x - viewW / 2) / tree.width) * 100;
  let top = ((state.cam.y - viewH / 2) / tree.height) * 100;
  let width = (viewW / tree.width) * 100;
  let height = (viewH / tree.height) * 100;

  if (left < 0) {
    width += left;
    left = 0;
  }
  if (top < 0) {
    height += top;
    top = 0;
  }
  if (left + width > 100) width = 100 - left;
  if (top + height > 100) height = 100 - top;

  minimapView.style.left = `${clamp(left, 0, 100)}%`;
  minimapView.style.top = `${clamp(top, 0, 100)}%`;
  minimapView.style.width = `${clamp(width, 1.8, 100)}%`;
  minimapView.style.height = `${clamp(height, 2.2, 100)}%`;
}

function jumpFromMinimap(clientX: number, clientY: number): void {
  if (state.introOpen || state.storyOpen) return;
  const rect = minimapFrame.getBoundingClientRect();
  const fx = clamp((clientX - rect.left) / rect.width, 0, 1);
  const fy = clamp((clientY - rect.top) / rect.height, 0, 1);
  stopAnim();
  state.cam = clampCam({
    x: fx * tree.width,
    y: fy * tree.height,
    k: state.cam.k,
  });
  applyCamera();
}

/* -------------------------------------------------------------------------- */
/*  Detail panel                                                               */
/* -------------------------------------------------------------------------- */

function kindLabel(kind: TreeNode["kind"]): string {
  switch (kind) {
    case "kernel":
      return "Núcleo";
    case "platform":
      return "Plataforma";
    case "project":
      return "Proyecto";
    default:
      return "Distribución";
  }
}

function makeChip(text: string, dotColor?: string): HTMLSpanElement {
  const chip = document.createElement("span");
  chip.className = "chip";
  if (dotColor) {
    const dot = document.createElement("i");
    dot.className = "chip__dot";
    dot.style.background = dotColor;
    chip.appendChild(dot);
  }
  chip.appendChild(document.createTextNode(text));
  return chip;
}

function mainChain(node: TreeNode): string[] {
  const chain = [node.id];
  const guard = new Set<string>([node.id]);
  let current = node;
  while (current.parents.length) {
    const preferred =
      current.parents.find((parent) => parent.type !== "legacy") ?? current.parents[0];
    if (guard.has(preferred.id)) break;
    const parent = byId.get(preferred.id);
    if (!parent) break;
    chain.unshift(parent.id);
    guard.add(parent.id);
    current = parent;
  }
  return chain;
}

function populateDetail(node: TreeNode): void {
  const era = eraById.get(node.era) ?? ERAS[0];
  detailEl.style.setProperty("--node-color", node.color);
  detailEl.style.setProperty("--node-rgb", node.rgb);

  must<HTMLElement>("detail-eyebrow").textContent = `Era ${era.range} · ${era.name}`;
  const statusEl = must<HTMLElement>("detail-status");
  statusEl.textContent = node.status === "archived" ? "Descontinuado" : "Activo";
  statusEl.dataset.status = node.status;
  must<HTMLElement>("detail-title").textContent = node.name;
  must<HTMLElement>("detail-tagline").textContent = node.tagline;
  must<HTMLElement>("detail-summary").textContent = node.summary;
  must<HTMLElement>("detail-history").textContent = node.history;
  must<HTMLElement>("detail-why").textContent = node.why;

  const chips = must<HTMLElement>("detail-chips");
  const chipItems: HTMLElement[] = [];
  if (
    node.family !== "root" &&
    node.familyName !== node.label &&
    node.familyName !== node.name
  ) {
    chipItems.push(makeChip(`Familia ${node.familyName}`, node.color));
  }
  chipItems.push(makeChip(`Desde ${node.born}`));
  chipItems.push(makeChip(kindLabel(node.kind)));
  chipItems.push(
    makeChip(
      node.children.length === 0
        ? "Sin derivadas"
        : `${node.children.length} ${node.children.length === 1 ? "derivada" : "derivadas"}`,
    ),
  );
  chips.replaceChildren(...chipItems);

  const lineage = must<HTMLElement>("detail-lineage");
  lineage.replaceChildren();
  if (node.parents.length === 0) {
    const only = document.createElement("span");
    only.className = "lineage__root";
    only.textContent = "El origen de todo";
    lineage.appendChild(only);
  } else {
    const chain = mainChain(node);
    chain.forEach((id, index) => {
      const item = byId.get(id);
      if (!item) return;
      if (index > 0) {
        const sep = document.createElement("span");
        sep.className = "lineage__sep";
        sep.setAttribute("aria-hidden", "true");
        sep.textContent = "→";
        lineage.appendChild(sep);
      }
      if (id === node.id) {
        const current = document.createElement("strong");
        current.textContent = item.label;
        current.style.color = node.color;
        lineage.appendChild(current);
      } else {
        const link = document.createElement("button");
        link.type = "button";
        link.className = "lineage__link";
        link.dataset.id = item.id;
        link.textContent = item.label;
        link.addEventListener("click", () => selectNode(item.id));
        lineage.appendChild(link);
      }
    });
  }

  const childrenWrap = must<HTMLElement>("detail-children");
  childrenWrap.replaceChildren();
  if (node.children.length === 0) {
    const empty = document.createElement("p");
    empty.className = "detail__empty";
    empty.textContent = "No tiene derivadas registradas en este mapa. Es una hoja de esta rama.";
    childrenWrap.appendChild(empty);
  } else {
    for (const childId of node.children) {
      const child = byId.get(childId);
      if (!child) continue;
      const button = document.createElement("button");
      button.type = "button";
      button.className = "child-pill";
      button.dataset.id = child.id;
      const dot = document.createElement("i");
      dot.className = "child-pill__dot";
      dot.style.background = child.color;
      const name = document.createElement("span");
      name.textContent = child.label;
      const year = document.createElement("em");
      year.textContent = String(child.born);
      button.append(dot, name, year);
      button.addEventListener("click", () => selectNode(child.id));
      childrenWrap.appendChild(button);
    }
  }

  const actions = must<HTMLElement>("detail-actions");
  actions.replaceChildren();
  if (node.official) {
    const official = document.createElement("a");
    official.className = "action-link";
    official.href = node.official;
    official.target = "_blank";
    official.rel = "noopener noreferrer";
    official.textContent = "Sitio oficial ↗";
    actions.appendChild(official);
  }
  const wiki = document.createElement("a");
  wiki.className = "action-link action-link--ghost";
  wiki.href = node.wikipedia;
  wiki.target = "_blank";
  wiki.rel = "noopener noreferrer";
  wiki.textContent = "Wikipedia ↗";
  actions.appendChild(wiki);

  const permalink = must<HTMLAnchorElement>("detail-permalink");
  permalink.href = `/distro/${node.id}/`;
}

function clearFreeFocus(): void {
  nodeEls.forEach((el) => el.classList.remove("is-active", "is-related"));
  edgeEls.forEach((el) => el.classList.remove("is-related"));
  stage.classList.remove("has-focus");
}

function selectNode(
  id: string,
  opts: { duration?: number; focusPanel?: boolean } = {},
): void {
  const node = byId.get(id);
  if (!node) return;
  if (state.storyOpen) exitStory(false);
  stopAnim();

  clearFreeFocus();
  state.activeId = id;
  lastFocusId = id;

  const related = new Set<string>([
    id,
    ...collectAncestors(id),
    ...collectDescendants(id),
  ]);

  nodeEls.forEach((el) => {
    const nid = el.dataset.id ?? "";
    el.classList.toggle("is-active", nid === id);
    el.classList.toggle("is-related", nid !== id && related.has(nid));
  });
  edgeEls.forEach((el) => {
    const from = el.dataset.from ?? "";
    const to = el.dataset.to ?? "";
    el.classList.toggle("is-related", related.has(from) && related.has(to));
  });
  stage.classList.add("has-focus");

  populateDetail(node);
  state.detailOpen = true;
  detailEl.classList.add("is-open");
  detailEl.setAttribute("aria-hidden", "false");
  body.classList.add("detail-open");
  detailScroll.scrollTop = 0;
  detailEl.classList.remove("at-end");
  syncUrl();

  fitNodes([id], {
    duration: opts.duration ?? (prefersReduced ? 0 : 720),
    maxK: 1.15,
    labelPad: 280,
    pad: 28,
  });

  if (opts.focusPanel !== false) {
    window.setTimeout(
      () => detailClose.focus({ preventScroll: true }),
      prefersReduced ? 0 : 260,
    );
  }
}

function closeDetail(opts: { restoreFocus?: boolean } = {}): void {
  if (!state.detailOpen) return;
  state.detailOpen = false;
  state.activeId = null;
  body.classList.remove("detail-open");
  detailEl.classList.remove("is-open");
  detailEl.setAttribute("aria-hidden", "true");
  clearFreeFocus();
  syncUrl();
  applyCamera();

  if (opts.restoreFocus !== false && lastFocusId) {
    nodeElById.get(lastFocusId)?.focus({ preventScroll: true });
  }
}

function syncUrl(): void {
  const url = new URL(window.location.href);
  if (state.activeId) url.searchParams.set("node", state.activeId);
  else url.searchParams.delete("node");
  const query = url.searchParams.toString();
  window.history.replaceState(null, "", `${url.pathname}${query ? `?${query}` : ""}${url.hash}`);
}

function showToast(message: string): void {
  toastEl.textContent = message;
  toastEl.classList.add("is-visible");
  window.setTimeout(() => toastEl.classList.remove("is-visible"), 1900);
}

async function copyPermalink(): Promise<void> {
  if (!state.activeId) return;
  const link = `${window.location.origin}/?node=${state.activeId}`;
  try {
    await navigator.clipboard.writeText(link);
    showToast("Enlace copiado");
  } catch {
    showToast("No se pudo copiar. Copia la URL de la barra.");
  }
}

/* -------------------------------------------------------------------------- */
/*  Intro                                                                      */
/* -------------------------------------------------------------------------- */

function hideIntro(instant = false): void {
  if (!state.introOpen) return;
  state.introOpen = false;
  body.classList.remove("intro-open");
  stage.inert = false;
  hud.inert = false;
  intro.setAttribute("aria-hidden", "true");
  intro.classList.add("intro--leaving");
  if (instant) {
    intro.classList.add("intro--gone");
  } else {
    window.setTimeout(() => intro.classList.add("intro--gone"), 700);
  }
}

function exploreFromIntro(): void {
  if (!state.introOpen) return;
  hideIntro(false);
  goHomeView(prefersReduced ? 0 : 950);
  window.setTimeout(() => stage.focus({ preventScroll: true }), 30);
}

/* -------------------------------------------------------------------------- */
/*  Story mode                                                                 */
/* -------------------------------------------------------------------------- */

const storySteps = must<HTMLElement>("story-steps");
const storyStepEls = Array.from(storySteps.children) as HTMLElement[];
const storyKicker = must<HTMLElement>("story-kicker");
const storyEra = must<HTMLElement>("story-era");
const storyTitle = must<HTMLElement>("story-title");
const storyBody = must<HTMLElement>("story-body");
const storyPrev = must<HTMLButtonElement>("story-prev");
const storyNext = must<HTMLButtonElement>("story-next");
const storyCount = must<HTMLElement>("story-count");

function enterStory(startIndex = 0): void {
  if (state.introOpen) hideIntro(true);
  if (state.detailOpen) closeDetail({ restoreFocus: false });
  stopAnim();
  state.storyOpen = true;
  body.classList.add("story-open");
  stage.classList.add("story-active");
  storyEl.classList.add("is-open");
  storyEl.setAttribute("aria-hidden", "false");
  storyOpenBtn.setAttribute("aria-pressed", "true");
  storyOpenBtn.setAttribute("aria-label", "Salir del recorrido");
  storyOpenIcon.innerHTML = closeIconSvg;
  if (storyOpenLabel) storyOpenLabel.textContent = "Salir";
  showScene(startIndex);
}

function showScene(index: number, duration = 950): void {
  const i = clamp(index, 0, scenes.length - 1);
  const scene = scenes[i];
  const era = eraById.get(scene.era) ?? ERAS[0];
  state.storyIndex = i;
  state.sceneOverview = Boolean(scene.overview);

  storyKicker.textContent = scene.overview ? "Mapa completo" : "Recorrido guiado";
  storyEra.textContent = `${era.range} · ${era.name}`;
  storyTitle.textContent = scene.title;
  storyBody.textContent = scene.body;
  storyStepEls.forEach((step, stepIndex) => {
    step.classList.toggle("is-active", stepIndex === i);
    step.classList.toggle("is-done", stepIndex < i);
  });
  storyCount.textContent = `${String(i + 1).padStart(2, "0")} / ${String(scenes.length).padStart(2, "0")}`;
  storyPrev.disabled = i === 0;
  const isLast = i === scenes.length - 1;
  storyNext.innerHTML = `${isLast ? "Explorar libremente" : "Siguiente"} ${arrowRightSvg}`;

  applyEra(scene.era, `Recorrido · ${i + 1}/${scenes.length}`);
  state.storyCardH = storyEl.offsetHeight;

  const focusIds = scene.focus.includes("__all__")
    ? tree.nodes.map((node) => node.id)
    : scene.focus;
  const closure = new Set<string>(focusIds);
  for (const id of focusIds) {
    for (const ancestor of collectAncestors(id)) closure.add(ancestor);
  }

  nodeEls.forEach((el) => {
    el.classList.toggle("is-story-focus", closure.has(el.dataset.id ?? ""));
  });
  edgeEls.forEach((el) => {
    const from = el.dataset.from ?? "";
    const to = el.dataset.to ?? "";
    el.classList.toggle("is-story-edge", closure.has(from) && closure.has(to));
  });
  stage.classList.toggle("story-dim", scene.dim);
  stage.classList.toggle("story-no-dim", !scene.dim);

  if (scene.overview) {
    fitNodes(["__all__"], {
      duration: prefersReduced ? 0 : duration,
      maxK: 0.95,
      labelPad: 0,
      pad: 16,
      includeTimeline: true,
    });
  } else {
    fitNodes(focusIds, {
      duration: prefersReduced ? 0 : duration,
      maxK: 1.15,
      labelPad: 280,
      pad: 34,
    });
  }
}

function exitStory(refit = false): void {
  if (!state.storyOpen) return;
  state.storyOpen = false;
  state.sceneOverview = false;
  storyEl.classList.remove("is-open");
  storyEl.setAttribute("aria-hidden", "true");
  body.classList.remove("story-open");
  stage.classList.remove("story-active", "story-dim", "story-no-dim");
  nodeEls.forEach((el) => el.classList.remove("is-story-focus"));
  edgeEls.forEach((el) => el.classList.remove("is-story-edge"));
  storyOpenBtn.setAttribute("aria-pressed", "false");
  storyOpenBtn.setAttribute("aria-label", "Iniciar recorrido guiado");
  storyOpenIcon.innerHTML = playIconSvg;
  if (storyOpenLabel) storyOpenLabel.textContent = "Recorrido";

  if (refit) {
    goHomeView(prefersReduced ? 0 : 760);
  } else {
    applyCamera();
  }
}

function nextScene(): void {
  if (state.storyIndex >= scenes.length - 1) {
    exitStory(true);
  } else {
    showScene(state.storyIndex + 1);
  }
}

function prevScene(): void {
  if (state.storyIndex > 0) showScene(state.storyIndex - 1);
}

/* -------------------------------------------------------------------------- */
/*  Search                                                                     */
/* -------------------------------------------------------------------------- */

const searchState = {
  results: [] as string[],
  activeIndex: 0,
};

const searchIndex = tree.nodes.map((node) => ({
  node,
  haystack: normalize(
    [
      node.name,
      node.label,
      node.familyName,
      node.eraName,
      String(node.born),
      node.tagline,
      node.summary,
      ...node.tags,
    ].join(" "),
  ),
}));

function featuredNodes(): TreeNode[] {
  const preferred = [
    "debian",
    "ubuntu",
    "arch",
    "fedora",
    "nixos",
    "alpine",
    "android",
    "steamos-3",
    "bazzite",
  ];
  return preferred
    .map((id) => byId.get(id))
    .filter((node): node is TreeNode => Boolean(node));
}

function findMatches(query: string): { nodes: TreeNode[]; total: number } {
  const q = normalize(query.trim());
  if (!q) {
    const featured = featuredNodes();
    return { nodes: featured, total: tree.nodes.length };
  }
  const tokens = q.split(/\s+/).filter(Boolean);
  const scored: { node: TreeNode; score: number }[] = [];

  for (const entry of searchIndex) {
    if (!tokens.every((token) => entry.haystack.includes(token))) continue;
    const { node } = entry;
    const name = normalize(node.name);
    const label = normalize(node.label);
    let score = 0;
    for (const token of tokens) {
      if (name.startsWith(token)) score += 90;
      else if (label.startsWith(token)) score += 80;
      else if (name.includes(token)) score += 55;
      else if (label.includes(token)) score += 45;
      else if (normalize(node.familyName).includes(token)) score += 30;
      else if (node.tags.some((tag) => normalize(tag).includes(token))) score += 28;
      else if (String(node.born) === token) score += 70;
      else score += 10;
    }
    if (node.family === "root") score += 8;
    if (node.major) score += 5;
    scored.push({ node, score });
  }

  scored.sort((a, b) => b.score - a.score || a.node.born - b.node.born);
  return { nodes: scored.slice(0, 10).map((item) => item.node), total: scored.length };
}

function resultMarkup(node: TreeNode, index: number): string {
  const era = eraById.get(node.era);
  return `<li role="presentation">
    <button class="result" type="button" role="option" aria-selected="false" data-id="${escapeHtml(node.id)}" data-index="${index}">
      <span class="result__dot" style="background:${escapeHtml(node.color)}"></span>
      <span class="result__main">
        <span class="result__name">${escapeHtml(node.name)}</span>
        <span class="result__tagline">${escapeHtml(node.tagline)}</span>
      </span>
      <span class="result__meta">${node.born}<small>${escapeHtml(era?.name ?? node.eraName)}</small></span>
    </button>
  </li>`;
}

function renderSearch(query: string): void {
  const { nodes, total } = findMatches(query);
  searchState.results = nodes.map((node) => node.id);
  searchState.activeIndex = 0;

  const q = query.trim();
  if (q) {
    searchMeta.textContent = `${total} ${total === 1 ? "resultado" : "resultados"} para «${q}»`;
  } else {
    searchMeta.textContent = `${tree.nodes.length} proyectos · empieza por estos o escribe para filtrar`;
  }

  if (nodes.length === 0) {
    searchResults.innerHTML =
      '<li class="search__empty">Nada por aquí. Prueba con «seguridad», «rolling», «Ubuntu» o «2011».</li>';
    return;
  }

  searchResults.innerHTML = nodes.map(resultMarkup).join("");
  updateSearchActive();
}

function updateSearchActive(): void {
  const buttons = Array.from(searchResults.querySelectorAll<HTMLButtonElement>(".result"));
  buttons.forEach((button, index) => {
    const active = index === searchState.activeIndex;
    button.classList.toggle("is-active", active);
    button.setAttribute("aria-selected", active ? "true" : "false");
    if (active) button.scrollIntoView({ block: "nearest" });
  });
}

function openSearch(): void {
  if (state.introOpen) hideIntro(true);
  if (searchDialog.open) return;
  searchInput.value = "";
  renderSearch("");
  searchDialog.showModal();
  body.classList.add("search-open");
  window.setTimeout(() => searchInput.focus(), 30);
}

function closeSearch(): void {
  if (searchDialog.open) searchDialog.close();
}

function chooseSearch(id: string): void {
  if (!byId.has(id)) return;
  closeSearch();
  selectNode(id);
}

function moveSearch(delta: number): void {
  if (searchState.results.length === 0) return;
  searchState.activeIndex =
    (searchState.activeIndex + delta + searchState.results.length) %
    searchState.results.length;
  updateSearchActive();
}

/* -------------------------------------------------------------------------- */
/*  Events                                                                     */
/* -------------------------------------------------------------------------- */

// Intro.
must<HTMLButtonElement>("intro-explore").addEventListener("click", exploreFromIntro);
must<HTMLButtonElement>("intro-story").addEventListener("click", () => enterStory(0));

// Top bar.
must<HTMLButtonElement>("search-open").addEventListener("click", openSearch);
storyOpenBtn.addEventListener("click", () => {
  if (state.storyOpen) exitStory(false);
  else enterStory(0);
});

// HUD.
zoomInBtn.addEventListener("click", () => zoomAtCenter(1.3));
zoomOutBtn.addEventListener("click", () => zoomAtCenter(1 / 1.3));
must<HTMLButtonElement>("zoom-fit").addEventListener("click", () => {
  fitNodes(["__all__"], {
    duration: prefersReduced ? 0 : 800,
    maxK: 0.95,
    labelPad: 0,
    pad: 16,
    includeTimeline: true,
  });
});

// Nodes.
nodeEls.forEach((el) => {
  el.addEventListener("click", () => {
    const id = el.dataset.id;
    if (id) selectNode(id);
  });
});

// Detail.
detailClose.addEventListener("click", () => closeDetail());
detailScrim.addEventListener("click", () => closeDetail());
must<HTMLButtonElement>("detail-copy").addEventListener("click", copyPermalink);
detailScroll.addEventListener(
  "scroll",
  () => {
    const atEnd =
      detailScroll.scrollTop + detailScroll.clientHeight >= detailScroll.scrollHeight - 8;
    detailEl.classList.toggle("at-end", atEnd);
  },
  { passive: true },
);

// Story.
storyClose.addEventListener("click", () => exitStory(false));
storyPrev.addEventListener("click", prevScene);
storyNext.addEventListener("click", nextScene);

// Search.
searchInput.addEventListener("input", () => renderSearch(searchInput.value));
searchInput.addEventListener("keydown", (event) => {
  if (event.key === "ArrowDown") {
    event.preventDefault();
    moveSearch(1);
  } else if (event.key === "ArrowUp") {
    event.preventDefault();
    moveSearch(-1);
  } else if (event.key === "Enter") {
    event.preventDefault();
    const id = searchState.results[searchState.activeIndex];
    if (id) chooseSearch(id);
  }
});
searchResults.addEventListener("click", (event) => {
  const target = (event.target as HTMLElement).closest<HTMLButtonElement>(".result");
  if (target?.dataset.id) chooseSearch(target.dataset.id);
});
searchResults.addEventListener("mousemove", (event) => {
  const target = (event.target as HTMLElement).closest<HTMLButtonElement>(".result");
  if (!target) return;
  const index = Number(target.dataset.index);
  if (Number.isFinite(index) && index !== searchState.activeIndex) {
    searchState.activeIndex = index;
    updateSearchActive();
  }
});
searchDialog.addEventListener("click", (event) => {
  if (event.target === searchDialog) closeSearch();
});
searchDialog.addEventListener("close", () => {
  body.classList.remove("search-open");
});
searchDialog.addEventListener("cancel", () => {
  body.classList.remove("search-open");
});

// Wheel zoom.
stage.addEventListener(
  "wheel",
  (event) => {
    if (state.introOpen || state.storyOpen) return;
    event.preventDefault();
    const intensity = event.ctrlKey ? 0.01 : 0.0018;
    const factor = clamp(Math.exp(-event.deltaY * intensity), 0.72, 1.32);
    zoomAt(event.clientX, event.clientY, state.cam.k * factor);
  },
  { passive: false },
);

// Double click to zoom.
stage.addEventListener("dblclick", (event) => {
  if (state.introOpen || state.storyOpen) return;
  if ((event.target as HTMLElement).closest(".node")) return;
  zoomAt(event.clientX, event.clientY, state.cam.k * 1.55);
});

// Drag, pan and pinch.
const pointers = new Map<number, { x: number; y: number }>();
let dragStart: { x: number; y: number; cam: Cam } | null = null;
let pinchStart: {
  dist: number;
  mid: { x: number; y: number };
  cam: Cam;
} | null = null;

function resetDragFromRemainingPointer(): void {
  const remaining = [...pointers.values()];
  if (remaining.length === 1) {
    dragStart = {
      x: remaining[0].x,
      y: remaining[0].y,
      cam: { ...state.cam },
    };
  } else {
    dragStart = null;
  }
}

stage.addEventListener("pointerdown", (event) => {
  if (state.introOpen || state.storyOpen) return;
  if ((event.target as HTMLElement).closest(".node")) return;
  if (event.pointerType === "mouse" && event.button !== 0) return;

  stopAnim();
  pointers.set(event.pointerId, { x: event.clientX, y: event.clientY });
  try {
    stage.setPointerCapture(event.pointerId);
  } catch {
    /* ignore */
  }

  if (pointers.size === 1) {
    dragStart = { x: event.clientX, y: event.clientY, cam: { ...state.cam } };
    stage.classList.add("is-dragging");
  } else if (pointers.size === 2) {
    dragStart = null;
    const pts = [...pointers.values()];
    pinchStart = {
      dist: Math.hypot(pts[0].x - pts[1].x, pts[0].y - pts[1].y),
      mid: { x: (pts[0].x + pts[1].x) / 2, y: (pts[0].y + pts[1].y) / 2 },
      cam: { ...state.cam },
    };
  }
  event.preventDefault();
});

stage.addEventListener("pointermove", (event) => {
  if (!pointers.has(event.pointerId)) return;
  pointers.set(event.pointerId, { x: event.clientX, y: event.clientY });
  if (state.introOpen || state.storyOpen) return;

  if (pointers.size === 2 && pinchStart) {
    const pts = [...pointers.values()];
    const dist = Math.hypot(pts[0].x - pts[1].x, pts[0].y - pts[1].y);
    if (pinchStart.dist <= 0) return;
    const nextK = clamp(pinchStart.cam.k * (dist / pinchStart.dist), panoramaMinZoom(), 1.65);
    const mid = { x: (pts[0].x + pts[1].x) / 2, y: (pts[0].y + pts[1].y) / 2 };
    const rect = safeRect();
    const wx = pinchStart.cam.x + (pinchStart.mid.x - rect.cx) / pinchStart.cam.k;
    const wy = pinchStart.cam.y + (pinchStart.mid.y - rect.cy) / pinchStart.cam.k;
    state.cam = clampCam({
      x: wx - (mid.x - rect.cx) / nextK,
      y: wy - (mid.y - rect.cy) / nextK,
      k: nextK,
    });
    applyCamera();
  } else if (pointers.size === 1 && dragStart) {
    state.cam = clampCam({
      x: dragStart.cam.x - (event.clientX - dragStart.x) / dragStart.cam.k,
      y: dragStart.cam.y - (event.clientY - dragStart.y) / dragStart.cam.k,
      k: dragStart.cam.k,
    });
    applyCamera();
  }
});

function releasePointer(event: PointerEvent): void {
  if (!pointers.has(event.pointerId)) return;
  pointers.delete(event.pointerId);
  if (pointers.size < 2) pinchStart = null;
  if (pointers.size === 0) {
    dragStart = null;
    stage.classList.remove("is-dragging");
  } else {
    resetDragFromRemainingPointer();
  }
}

stage.addEventListener("pointerup", releasePointer);
stage.addEventListener("pointercancel", releasePointer);
stage.addEventListener("lostpointercapture", (event) => {
  if (pointers.has((event as PointerEvent).pointerId)) {
    releasePointer(event as PointerEvent);
  }
});
stage.addEventListener("dragstart", (event) => event.preventDefault());

// Minimap drag.
minimapFrame.addEventListener("pointerdown", (event) => {
  if (state.introOpen || state.storyOpen) return;
  state.minimapDrag = true;
  try {
    minimapFrame.setPointerCapture(event.pointerId);
  } catch {
    /* ignore */
  }
  jumpFromMinimap(event.clientX, event.clientY);
  event.preventDefault();
});
minimapFrame.addEventListener("pointermove", (event) => {
  if (!state.minimapDrag) return;
  jumpFromMinimap(event.clientX, event.clientY);
});
const stopMinimapDrag = () => {
  state.minimapDrag = false;
};
minimapFrame.addEventListener("pointerup", stopMinimapDrag);
minimapFrame.addEventListener("pointercancel", stopMinimapDrag);
minimapFrame.addEventListener("lostpointercapture", stopMinimapDrag);

// Keyboard.
window.addEventListener("keydown", (event) => {
  if (searchDialog.open) return;
  const target = event.target as HTMLElement | null;
  const typing =
    target &&
    (target.tagName === "INPUT" ||
      target.tagName === "TEXTAREA" ||
      target.isContentEditable);

  if ((event.metaKey || event.ctrlKey) && event.key.toLowerCase() === "k") {
    event.preventDefault();
    openSearch();
    return;
  }

  if (typing) return;

  if (state.storyOpen) {
    if (event.key === "ArrowRight") {
      event.preventDefault();
      nextScene();
    } else if (event.key === "ArrowLeft") {
      event.preventDefault();
      prevScene();
    } else if (event.key === "Escape") {
      event.preventDefault();
      exitStory(false);
    }
    return;
  }

  if (event.key === "Escape") {
    if (state.detailOpen) {
      event.preventDefault();
      closeDetail();
    } else if (state.introOpen) {
      event.preventDefault();
      exploreFromIntro();
    }
    return;
  }

  if (event.metaKey || event.ctrlKey || event.altKey) return;

  if (event.key === "/") {
    event.preventDefault();
    openSearch();
    return;
  }

  if (event.key === "0") {
    event.preventDefault();
    fitNodes(["__all__"], {
      duration: prefersReduced ? 0 : 700,
      maxK: 0.95,
      labelPad: 0,
      pad: 16,
      includeTimeline: true,
    });
    return;
  }

  if (event.key === "+" || event.key === "=") {
    event.preventDefault();
    zoomAtCenter(1.25);
    return;
  }
  if (event.key === "-" || event.key === "_") {
    event.preventDefault();
    zoomAtCenter(1 / 1.25);
    return;
  }

  const arrowKeys = ["ArrowLeft", "ArrowRight", "ArrowUp", "ArrowDown"];
  if (arrowKeys.includes(event.key)) {
    const inControl =
      target &&
      typeof target.closest === "function" &&
      target.closest(".topbar, .detail, .story, .hud, .intro");
    if (inControl) return;
    if (state.introOpen) return;
    event.preventDefault();
    const step = event.shiftKey ? 260 : 100;
    if (event.key === "ArrowLeft") panByScreen(-step, 0);
    if (event.key === "ArrowRight") panByScreen(step, 0);
    if (event.key === "ArrowUp") panByScreen(0, -step);
    if (event.key === "ArrowDown") panByScreen(0, step);
  }
});

// Resize.
window.addEventListener("resize", () => {
  vw = window.innerWidth;
  vh = window.innerHeight;
  applyCamera();
});

/* -------------------------------------------------------------------------- */
/*  Init                                                                       */
/* -------------------------------------------------------------------------- */

buildMinimap();
stage.tabIndex = -1;

const deepId = new URLSearchParams(window.location.search).get("node");
const validDeep = deepId && byId.has(deepId) ? deepId : null;

if (validDeep) {
  hideIntro(true);
  selectNode(validDeep, { duration: 0, focusPanel: false });
} else {
  goHomeView(0);
}

body.classList.add("is-ready");
