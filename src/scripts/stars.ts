import * as THREE from "three";
import { OrbitControls } from "three/addons/controls/OrbitControls.js";

type Lang = "es" | "en";
interface Loc {
  es: string;
  en: string;
}
interface RegistryNode {
  id: string;
  name: string;
  label?: string;
  born: number;
  family: string;
  kind: string;
  status: string;
  major?: boolean;
  logo?: string;
  tagline: Loc;
  summary: Loc;
  history: Loc;
  why: Loc;
  parents: { id: string; type: string }[];
}
interface Registry {
  version: string;
  updated: string;
  nodes: RegistryNode[];
}
interface EraDef {
  from: number;
  to: number;
  es: string;
  en: string;
  hex: string;
  color: THREE.Color;
}
type LabelMode = "focus" | "parent" | "child" | "grand" | "none";
interface StarObj {
  node: RegistryNode;
  disc: THREE.Sprite;
  halo: THREE.Sprite;
  label: HTMLElement;
  era: EraDef;
  curPos: THREE.Vector3;
  curScale: number;
  curHaloScale: number;
  curDiscOpacity: number;
  curHaloOpacity: number;
  targetPos: THREE.Vector3;
  targetScale: number;
  targetHaloScale: number;
  targetDiscOpacity: number;
  targetHaloOpacity: number;
  relDepth: number | null;
  labelMode: LabelMode;
  pickable: boolean;
  sx: number;
  sy: number;
  front: boolean;
}
interface EdgeLine {
  from: string;
  to: string;
  line: THREE.Line;
  material: THREE.LineBasicMaterial;
  positions: Float32Array;
  geometry: THREE.BufferGeometry;
  seed: number;
  curOpacity: number;
}

const app = document.getElementById("star-app");
if (app) void boot(app);

async function boot(root: HTMLElement): Promise<void> {
  const lang: Lang = root.dataset.lang === "en" ? "en" : "es";
  const ui = JSON.parse(document.getElementById("star-ui")?.textContent ?? "{}") as Record<string, string>;
  const reduced = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
  const loadingEl = document.getElementById("star-loading");
  const fallbackEl = document.getElementById("star-fallback");
  const canvasHost = document.getElementById("star-canvas");
  const labelsEl = document.getElementById("star-labels");
  const cardEl = document.getElementById("star-card");
  const closeBtn = document.getElementById("star-card-close");
  const treeEl = document.getElementById("star-tree");
  const treeList = document.getElementById("star-tree-list");
  const treeToggle = document.getElementById("star-tree-toggle");
  const treeClose = document.getElementById("star-tree-close");
  const treeRoot = document.getElementById("star-tree-root");
  const treeBackdrop = document.getElementById("star-tree-backdrop");
  if (!canvasHost || !labelsEl || !cardEl || !closeBtn || !treeEl || !treeList || !treeToggle) return;

  const fail = (): void => {
    loadingEl?.classList.add("is-done");
    fallbackEl?.classList.add("is-open");
  };

  const ERAS: EraDef[] = [
    { from: 1991, to: 1994, es: "Origen", en: "Origin", hex: "#F2B45C", color: new THREE.Color("#F2B45C") },
    { from: 1995, to: 2003, es: "Raíces", en: "Roots", hex: "#FF7A86", color: new THREE.Color("#FF7A86") },
    { from: 2004, to: 2009, es: "Explosión", en: "Explosion", hex: "#49D6E9", color: new THREE.Color("#49D6E9") },
    { from: 2010, to: 2016, es: "Bifurcaciones", en: "Branches", hex: "#A78BFA", color: new THREE.Color("#A78BFA") },
    { from: 2017, to: 2026, es: "Nueva ola", en: "New wave", hex: "#6EE7B7", color: new THREE.Color("#6EE7B7") },
  ];
  const FAMILIES: Record<string, Loc> = {
    root: { es: "Kernel", en: "Kernel" },
    debian: { es: "Debian", en: "Debian" },
    redhat: { es: "Red Hat", en: "Red Hat" },
    suse: { es: "SUSE", en: "SUSE" },
    slackware: { es: "Slackware", en: "Slackware" },
    arch: { es: "Arch", en: "Arch" },
    gentoo: { es: "Gentoo", en: "Gentoo" },
    independent: { es: "Independientes", en: "Independents" },
    embedded: { es: "Embebidos y móviles", en: "Embedded & mobile" },
  };
  const eraFor = (year: number): EraDef => ERAS.find((era) => year >= era.from && year <= era.to) ?? ERAS[ERAS.length - 1];
  const loc = (value: Loc | undefined): string => (value ? value[lang] || value.es : "");
  const shortName = (node: RegistryNode): string => node.label ?? node.name;
  const kindLabel = (kind: string): string =>
    ({ kernel: ui.kindKernel, distro: ui.kindDistro, platform: ui.kindPlatform, project: ui.kindProject })[kind] ?? kind;
  const familyLabel = (family: string): string => (FAMILIES[family] ? FAMILIES[family][lang] : family);

  let registry: Registry;
  try {
    const response = await fetch("/data/registry.json", { cache: "no-cache" });
    if (!response.ok) throw new Error(`registry ${response.status}`);
    registry = (await response.json()) as Registry;
    if (!Array.isArray(registry.nodes) || registry.nodes.length === 0) throw new Error("empty registry");
  } catch {
    fail();
    return;
  }
  const nodes = registry.nodes;
  const byId = new Map(nodes.map((node) => [node.id, node]));
  const rootNode = nodes.find((node) => node.family === "root") ?? nodes[0];

  // Primary-parent tree powers the depth stage and the sidebar. Unreachable
  // nodes (possible after discovery-engine imports) are attached to the root.
  const childrenMap = new Map<string, string[]>();
  nodes.forEach((node) => childrenMap.set(node.id, []));
  const primaryParent = new Map<string, string | null>();
  const reachable = new Set<string>([rootNode.id]);
  const walk = (id: string): void => {
    for (const child of childrenMap.get(id) ?? []) {
      if (reachable.has(child)) continue;
      reachable.add(child);
      walk(child);
    }
  };
  for (const node of nodes) {
    if (node.id === rootNode.id) {
      primaryParent.set(node.id, null);
      continue;
    }
    const parent = node.parents[0]?.id;
    const safeParent = parent && byId.has(parent) && parent !== node.id ? parent : rootNode.id;
    primaryParent.set(node.id, safeParent);
    childrenMap.get(safeParent)?.push(node.id);
  }
  walk(rootNode.id);
  for (const node of nodes) {
    if (reachable.has(node.id)) continue;
    primaryParent.set(node.id, rootNode.id);
    childrenMap.get(rootNode.id)?.push(node.id);
    reachable.add(node.id);
  }
  const byBorn = (a: string, b: string): number => {
    const na = byId.get(a);
    const nb = byId.get(b);
    return (na?.born ?? 0) - (nb?.born ?? 0) || (na?.name ?? "").localeCompare(nb?.name ?? "");
  };
  childrenMap.forEach((list) => list.sort(byBorn));

  let renderer: THREE.WebGLRenderer;
  try {
    renderer = new THREE.WebGLRenderer({ antialias: true, alpha: true, powerPreference: "high-performance" });
  } catch {
    fail();
    return;
  }
  renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 2));
  renderer.setClearColor(0x000000, 0);
  renderer.outputColorSpace = THREE.SRGBColorSpace;
  renderer.domElement.setAttribute("aria-hidden", "true");
  canvasHost.appendChild(renderer.domElement);

  const scene = new THREE.Scene();
  const camera = new THREE.PerspectiveCamera(50, 1, 0.1, 500);
  const FRONT_POS = new THREE.Vector3(0, 5.1, 35);
  const FRONT_TARGET = new THREE.Vector3(0, 1.2, -2);
  camera.position.copy(FRONT_POS);
  const controls = new OrbitControls(camera, renderer.domElement);
  controls.enableDamping = !reduced;
  controls.dampingFactor = 0.07;
  controls.rotateSpeed = 0.55;
  controls.zoomSpeed = 0.75;
  controls.panSpeed = 0.6;
  controls.minDistance = 6;
  controls.maxDistance = 72;
  controls.target.copy(FRONT_TARGET);
  controls.update();

  const makeCanvas = (size: number): { canvas: HTMLCanvasElement; ctx: CanvasRenderingContext2D } => {
    const canvas = document.createElement("canvas");
    canvas.width = size;
    canvas.height = size;
    return { canvas, ctx: canvas.getContext("2d") as CanvasRenderingContext2D };
  };
  const rgba = (hex: string, alpha: number): string => {
    const c = new THREE.Color(hex);
    return `rgba(${Math.round(c.r * 255)},${Math.round(c.g * 255)},${Math.round(c.b * 255)},${alpha})`;
  };
  const glowTextures = new Map<string, THREE.CanvasTexture>();
  const glowTexture = (era: EraDef): THREE.CanvasTexture => {
    const cached = glowTextures.get(era.hex);
    if (cached) return cached;
    const { canvas, ctx } = makeCanvas(128);
    const gradient = ctx.createRadialGradient(64, 64, 0, 64, 64, 62);
    gradient.addColorStop(0, "rgba(255,255,255,0.95)");
    gradient.addColorStop(0.14, rgba(era.hex, 0.9));
    gradient.addColorStop(0.36, rgba(era.hex, 0.34));
    gradient.addColorStop(0.66, rgba(era.hex, 0.08));
    gradient.addColorStop(1, rgba(era.hex, 0));
    ctx.fillStyle = gradient;
    ctx.fillRect(0, 0, 128, 128);
    const texture = new THREE.CanvasTexture(canvas);
    texture.colorSpace = THREE.SRGBColorSpace;
    glowTextures.set(era.hex, texture);
    return texture;
  };
  interface LogoStats {
    luminance: number;
    coverage: number;
    aspect: number;
  }
  const logoStatsCache = new WeakMap<HTMLImageElement, LogoStats>();
  const logoStats = (image: HTMLImageElement): LogoStats => {
    const cached = logoStatsCache.get(image);
    if (cached) return cached;
    const { canvas, ctx } = makeCanvas(24);
    ctx.drawImage(image, 0, 0, 24, 24);
    const data = ctx.getImageData(0, 0, 24, 24).data;
    let sum = 0;
    let weight = 0;
    let covered = 0;
    for (let i = 0; i < data.length; i += 4) {
      const alpha = data[i + 3] / 255;
      if (alpha < 0.1) continue;
      const lum = 0.2126 * data[i] + 0.7152 * data[i + 1] + 0.0722 * data[i + 2];
      sum += lum * alpha;
      weight += alpha;
      if (alpha > 0.5) covered += 1;
    }
    const stats: LogoStats = {
      luminance: weight > 0 ? sum / weight : 0,
      coverage: covered / (24 * 24),
      aspect: image.naturalWidth / Math.max(1, image.naturalHeight),
    };
    logoStatsCache.set(image, stats);
    return stats;
  };
  const discTexture = (node: RegistryNode, era: EraDef, logo: HTMLImageElement | null): THREE.CanvasTexture => {
    const { canvas, ctx } = makeCanvas(192);
    ctx.clearRect(0, 0, 192, 192);
    ctx.strokeStyle = "rgba(245,242,234,0.42)";
    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.arc(96, 96, 88, 0, Math.PI * 2);
    ctx.stroke();
    ctx.strokeStyle = rgba(era.hex, 0.5);
    ctx.lineWidth = 1.5;
    ctx.beginPath();
    ctx.arc(96, 96, 78, 0, Math.PI * 2);
    ctx.stroke();
    ctx.fillStyle = "rgba(17,23,38,0.95)";
    ctx.beginPath();
    ctx.arc(96, 96, 68, 0, Math.PI * 2);
    ctx.fill();
    ctx.strokeStyle = rgba(era.hex, 0.85);
    ctx.lineWidth = 2.5;
    ctx.beginPath();
    ctx.arc(96, 96, 68, 0, Math.PI * 2);
    ctx.stroke();
    ctx.save();
    ctx.beginPath();
    ctx.arc(96, 96, 62, 0, Math.PI * 2);
    ctx.clip();
    const halo = ctx.createRadialGradient(96, 96, 8, 96, 96, 62);
    halo.addColorStop(0, rgba(era.hex, 0.16));
    halo.addColorStop(1, rgba(era.hex, 0));
    ctx.fillStyle = halo;
    ctx.fillRect(28, 28, 136, 136);
    if (logo && logo.naturalWidth > 0 && logo.naturalHeight > 0) {
      const stats = logoStats(logo);
      // Dark or very sparse transparent marks disappear on the dark disc, so
      // they get a warm badge behind them (e.g. Devuan, DD-WRT).
      const needsBadge = stats.luminance < 46 || stats.coverage < 0.08;
      const wide = stats.aspect > 2.1;
      if (needsBadge) {
        ctx.fillStyle = "rgba(245,242,234,0.95)";
        if (wide) {
          ctx.beginPath();
          ctx.roundRect(28, 68, 136, 56, 18);
          ctx.fill();
        } else {
          ctx.beginPath();
          ctx.arc(96, 96, 47, 0, Math.PI * 2);
          ctx.fill();
        }
      }
      const maxW = needsBadge ? (wide ? 124 : 86) : 112;
      const maxH = needsBadge ? (wide ? 42 : 86) : 100;
      const scale = Math.min(maxW / logo.naturalWidth, maxH / logo.naturalHeight);
      const w = logo.naturalWidth * scale;
      const h = logo.naturalHeight * scale;
      ctx.imageSmoothingQuality = "high";
      ctx.drawImage(logo, 96 - w / 2, 96 - h / 2, w, h);
    } else {
      ctx.fillStyle = "#F5F2EA";
      ctx.font = "600 46px 'Space Grotesk', sans-serif";
      ctx.textAlign = "center";
      ctx.textBaseline = "middle";
      ctx.fillText(shortName(node).slice(0, 2).toUpperCase(), 96, 100);
    }
    ctx.restore();
    const texture = new THREE.CanvasTexture(canvas);
    texture.colorSpace = THREE.SRGBColorSpace;
    texture.anisotropy = Math.min(4, renderer.capabilities.getMaxAnisotropy());
    return texture;
  };
  const loadLogo = (src: string | undefined): Promise<HTMLImageElement | null> =>
    new Promise((resolve) => {
      if (!src) {
        resolve(null);
        return;
      }
      const image = new Image();
      image.decoding = "async";
      image.onload = () => resolve(image);
      image.onerror = () => resolve(null);
      image.src = src;
    });

  const logos = await Promise.all(nodes.map((node) => loadLogo(node.logo)));
  const starGroup = new THREE.Group();
  scene.add(starGroup);
  const starObjs: StarObj[] = [];
  const objById = new Map<string, StarObj>();
  nodes.forEach((node, index) => {
    const era = eraFor(node.born);
    const halo = new THREE.Sprite(
      new THREE.SpriteMaterial({ map: glowTexture(era), transparent: true, blending: THREE.AdditiveBlending, depthWrite: false, opacity: 0 }),
    );
    halo.scale.setScalar(2);
    halo.renderOrder = 1;
    const disc = new THREE.Sprite(new THREE.SpriteMaterial({ map: discTexture(node, era, logos[index] ?? null), transparent: true, depthWrite: false, opacity: 0 }));
    disc.scale.setScalar(1);
    disc.renderOrder = 2;
    starGroup.add(halo, disc);
    const label = document.createElement("div");
    label.className = "star-label";
    label.style.setProperty("--c", era.hex);
    const strong = document.createElement("strong");
    strong.textContent = shortName(node);
    const em = document.createElement("em");
    em.textContent = `${node.born}`;
    label.append(strong, em);
    labelsEl.appendChild(label);
    const obj: StarObj = {
      node,
      disc,
      halo,
      label,
      era,
      curPos: new THREE.Vector3(0, 3.2, 8),
      curScale: 0.01,
      curHaloScale: 0.01,
      curDiscOpacity: 0,
      curHaloOpacity: 0,
      targetPos: new THREE.Vector3(0, 3.2, 8),
      targetScale: 0.01,
      targetHaloScale: 0.01,
      targetDiscOpacity: 0,
      targetHaloOpacity: 0,
      relDepth: null,
      labelMode: "none",
      pickable: false,
      sx: 0,
      sy: 0,
      front: false,
    };
    starObjs.push(obj);
    objById.set(node.id, obj);
  });

  // Dynamic lineage lines, rewritten every frame from animated star positions.
  const edgeGroup = new THREE.Group();
  scene.add(edgeGroup);
  const SEGMENTS = 16;
  const edgeLines: EdgeLine[] = [];
  let edgeSeed = 0;
  for (const node of nodes) {
    for (const parent of node.parents) {
      if (!byId.has(parent.id)) continue;
      edgeSeed += 1;
      const positions = new Float32Array((SEGMENTS + 1) * 3);
      const geometry = new THREE.BufferGeometry();
      geometry.setAttribute("position", new THREE.BufferAttribute(positions, 3));
      const material = new THREE.LineBasicMaterial({
        color: eraFor(node.born).color,
        transparent: true,
        opacity: 0,
        blending: THREE.AdditiveBlending,
        depthWrite: false,
      });
      const line = new THREE.Line(geometry, material);
      line.frustumCulled = false;
      line.visible = false;
      edgeGroup.add(line);
      edgeLines.push({ from: parent.id, to: node.id, line, material, positions, geometry, seed: edgeSeed, curOpacity: 0 });
    }
  }

  // Deep starfield background.
  const seeded = (seed: number): (() => number) => {
    let a = seed;
    return () => {
      a |= 0;
      a = (a + 0x6d2b79f5) | 0;
      let t = Math.imul(a ^ (a >>> 15), 1 | a);
      t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
      return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
    };
  };
  const rand = seeded(1991);
  const bgCount = 1500;
  const bgPositions = new Float32Array(bgCount * 3);
  const bgColors = new Float32Array(bgCount * 3);
  const bgPalette = [new THREE.Color("#F5F2EA"), new THREE.Color("#BFD9FF"), new THREE.Color("#FFE2B8"), new THREE.Color("#D7C7FF"), new THREE.Color("#B8F3F8")];
  for (let i = 0; i < bgCount; i += 1) {
    const theta = rand() * Math.PI * 2;
    const phi = Math.acos(2 * rand() - 1);
    const r = 62 + rand() * 115;
    bgPositions[i * 3] = Math.sin(phi) * Math.cos(theta) * r;
    bgPositions[i * 3 + 1] = Math.cos(phi) * r;
    bgPositions[i * 3 + 2] = Math.sin(phi) * Math.sin(theta) * r;
    const c = bgPalette[Math.floor(rand() * bgPalette.length)];
    const brightness = 0.4 + rand() * 0.6;
    bgColors[i * 3] = c.r * brightness;
    bgColors[i * 3 + 1] = c.g * brightness;
    bgColors[i * 3 + 2] = c.b * brightness;
  }
  const bgGeo = new THREE.BufferGeometry();
  bgGeo.setAttribute("position", new THREE.BufferAttribute(bgPositions, 3));
  bgGeo.setAttribute("color", new THREE.BufferAttribute(bgColors, 3));
  const bgStars = new THREE.Points(
    bgGeo,
    new THREE.PointsMaterial({
      size: 0.6,
      vertexColors: true,
      transparent: true,
      opacity: 0.92,
      depthWrite: false,
      fog: false,
      blending: THREE.AdditiveBlending,
      sizeAttenuation: true,
    }),
  );
  scene.add(bgStars);

  let vw = 1;
  let vh = 1;
  const setSize = (): void => {
    vw = Math.max(1, canvasHost.clientWidth);
    vh = Math.max(1, canvasHost.clientHeight);
    renderer.setSize(vw, vh, false);
    camera.aspect = vw / vh;
    camera.updateProjectionMatrix();
  };
  setSize();
  window.addEventListener("resize", setSize);
  new ResizeObserver(setSize).observe(canvasHost);

  /* --------------------------------------------------------------- focus UI */
  const expanded = new Set<string>();
  let focusId = rootNode.id;
  let hovered: StarObj | null = null;
  const treeRows = new Map<string, { row: HTMLElement; chev: HTMLButtonElement; group: HTMLUListElement | null }>();
  let treeOpen = window.innerWidth > 860;

  const setTreeOpen = (open: boolean): void => {
    treeOpen = open;
    treeEl.classList.toggle("is-closed", !open);
    treeBackdrop?.classList.toggle("is-open", open && window.innerWidth <= 860);
    treeToggle.setAttribute("aria-expanded", String(open));
  };
  treeToggle.addEventListener("click", () => setTreeOpen(!treeOpen));
  treeClose?.addEventListener("click", () => setTreeOpen(false));
  treeBackdrop?.addEventListener("click", () => setTreeOpen(false));
  treeRoot?.addEventListener("click", () => focusNode(rootNode.id, true));
  window.matchMedia("(max-width: 860px)").addEventListener("change", (event) => setTreeOpen(!event.matches));

  const buildTree = (id: string): HTMLElement => {
    const node = byId.get(id) ?? rootNode;
    const era = eraFor(node.born);
    const item = document.createElement("li");
    const row = document.createElement("div");
    row.className = "star-tree__row";
    row.dataset.id = id;
    const children = childrenMap.get(id) ?? [];
    const chev = document.createElement("button");
    chev.type = "button";
    chev.className = "star-tree__chev";
    chev.textContent = "▸";
    chev.setAttribute("aria-label", `${ui.treeTitle}: ${shortName(node)}`);
    if (children.length === 0) chev.classList.add("is-leaf");
    const nodeBtn = document.createElement("button");
    nodeBtn.type = "button";
    nodeBtn.className = "star-tree__node";
    const dot = document.createElement("i");
    dot.style.setProperty("--c", era.hex);
    const name = document.createElement("span");
    name.textContent = shortName(node);
    const year = document.createElement("em");
    year.textContent = `${node.born}`;
    nodeBtn.append(dot, name, year);
    nodeBtn.addEventListener("click", () => focusNode(id, true));
    row.append(chev, nodeBtn);
    item.appendChild(row);
    let group: HTMLUListElement | null = null;
    if (children.length > 0) {
      group = document.createElement("ul");
      group.className = "star-tree__group";
      for (const child of children) group.appendChild(buildTree(child));
      item.appendChild(group);
      chev.addEventListener("click", () => {
        if (expanded.has(id)) expanded.delete(id);
        else expanded.add(id);
        renderTreeState();
      });
    }
    treeRows.set(id, { row, chev, group });
    return item;
  };
  const rootList = document.createElement("ul");
  rootList.className = "star-tree__group";
  rootList.appendChild(buildTree(rootNode.id));
  treeList.appendChild(rootList);

  const renderTreeState = (): void => {
    for (const [id, entry] of treeRows) {
      entry.row.classList.toggle("is-active", id === focusId);
      const open = expanded.has(id);
      entry.chev.classList.toggle("is-open", open);
      entry.group?.classList.toggle("is-collapsed", !open);
    }
  };

  const fillCard = (obj: StarObj): void => {
    const node = obj.node;
    const titleEl = document.getElementById("star-card-title");
    const kickerEl = document.getElementById("star-card-kicker");
    const metaEl = document.getElementById("star-card-meta");
    const taglineEl = document.getElementById("star-card-tagline");
    const summaryEl = document.getElementById("star-card-summary");
    const linkEl = document.getElementById("star-card-link");
    const linkLabel = document.getElementById("star-card-link-label");
    if (!titleEl || !kickerEl || !metaEl || !taglineEl || !summaryEl || !linkEl || !linkLabel) return;
    kickerEl.textContent = ui.cardKicker ?? "";
    titleEl.textContent = shortName(node);
    metaEl.replaceChildren();
    const chip = (text: string, color?: string): HTMLElement => {
      const span = document.createElement("span");
      span.className = "star-card__chip";
      if (color) {
        const dot = document.createElement("i");
        dot.style.setProperty("--c", color);
        span.appendChild(dot);
      }
      span.appendChild(document.createTextNode(text));
      return span;
    };
    metaEl.appendChild(chip(`${ui.chipBorn} ${node.born}`, obj.era.hex));
    metaEl.appendChild(chip(familyLabel(node.family)));
    metaEl.appendChild(chip(kindLabel(node.kind)));
    metaEl.appendChild(chip(node.status === "archived" ? ui.chipStatusArchived : ui.chipStatusActive));
    taglineEl.textContent = loc(node.tagline);
    summaryEl.textContent = loc(node.summary);
    linkEl.setAttribute("href", `/distro/${node.id}/`);
    linkLabel.textContent = ui.open ?? "";
  };
  const openCard = (obj: StarObj): void => {
    fillCard(obj);
    cardEl.classList.add("is-open");
    cardEl.setAttribute("aria-hidden", "false");
  };
  const closeCard = (): void => {
    cardEl.classList.remove("is-open");
    cardEl.setAttribute("aria-hidden", "true");
  };
  closeBtn.addEventListener("click", closeCard);

  /* --------------------------------------------------------- depth staging */
  const FRONT = new THREE.Vector3(0, 4.8, 8);
  const stageTargets = (id: string): void => {
    const narrow = vw / vh < 0.82;
    for (const obj of starObjs) {
      obj.relDepth = null;
      obj.labelMode = "none";
      obj.pickable = false;
      obj.targetDiscOpacity = 0;
      obj.targetHaloOpacity = 0;
      obj.targetScale = 0.2;
      obj.targetHaloScale = 0.4;
      obj.label.classList.remove("is-visible", "is-selected", "is-parent", "is-depth1", "is-depth2", "is-depth3");
    }
    const focus = objById.get(id);
    if (!focus) return;
    focus.relDepth = 0;
    focus.targetPos.copy(FRONT);
    focus.targetScale = narrow ? 4.8 : 5.8;
    focus.targetHaloScale = focus.targetScale * 2.45;
    focus.targetDiscOpacity = 1;
    focus.targetHaloOpacity = 0.85;
    focus.labelMode = "focus";
    focus.pickable = true;

    const groups = new Map<number, StarObj[]>();
    const queue: { id: string; depth: number }[] = [{ id, depth: 0 }];
    while (queue.length > 0) {
      const current = queue.shift();
      if (!current) break;
      for (const childId of childrenMap.get(current.id) ?? []) {
        const child = objById.get(childId);
        if (!child) continue;
        const depth = current.depth + 1;
        if (depth > 4) continue;
        child.relDepth = depth;
        const list = groups.get(depth) ?? [];
        list.push(child);
        groups.set(depth, list);
        queue.push({ id: childId, depth });
      }
    }
    const specs: Record<number, { z: number; colsNarrow: number; colsWide: number; xStep: number; yTop: number; yStep: number; scale: number; disc: number; halo: number; label: LabelMode; pick: boolean }> = {
      1: { z: -2.5, colsNarrow: 2, colsWide: 5, xStep: narrow ? 3.5 : 4.9, yTop: narrow ? 2.6 : 5.0, yStep: narrow ? 2.6 : 3.35, scale: narrow ? 2.25 : 2.6, disc: 0.84, halo: 0.46, label: "child", pick: true },
      2: { z: -10, colsNarrow: 2, colsWide: 6, xStep: narrow ? 2.8 : 3.9, yTop: narrow ? -1.6 : 0.5, yStep: narrow ? 2.1 : 2.8, scale: narrow ? 1.65 : 1.85, disc: 0.64, halo: 0.3, label: "grand", pick: true },
      3: { z: -17, colsNarrow: 2, colsWide: 5, xStep: narrow ? 2.3 : 3.4, yTop: -2.9, yStep: 2.5, scale: 1.3, disc: 0.4, halo: 0.18, label: "none", pick: true },
      4: { z: -23, colsNarrow: 2, colsWide: 4, xStep: 3.0, yTop: -5.2, yStep: 2.2, scale: 0.9, disc: 0.2, halo: 0.09, label: "none", pick: false },
    };
    for (const [depth, list] of groups) {
      const spec = specs[depth];
      if (!spec) continue;
      const cap = narrow ? (depth === 1 ? 4 : depth === 2 ? 4 : 0) : depth === 1 ? 10 : depth === 2 ? 6 : depth === 3 ? 5 : 4;
      if (cap === 0) continue;
      // Keep the stage legible: majors first, then oldest. Everything else
      // stays reachable through the lineage tree and the 2D map.
      const priority = [...list].sort(
        (a, b) => Number(Boolean(b.node.major)) - Number(Boolean(a.node.major)) || a.node.born - b.node.born,
      );
      const shown = priority.slice(0, cap);
      const cols = Math.min(shown.length, narrow ? spec.colsNarrow : spec.colsWide);
      shown.forEach((obj, index) => {
        const row = Math.floor(index / cols);
        const col = index % cols;
        const inRow = Math.min(cols, shown.length - row * cols);
        const x = (col - (inRow - 1) / 2) * spec.xStep + (row % 2 === 0 ? 0 : 0.5);
        const y = spec.yTop - row * spec.yStep + Math.sin(index * 1.9 + depth) * 0.3;
        const z = spec.z - row * 1.5;
        obj.targetPos.set(x, y, z);
        obj.targetScale = spec.scale;
        obj.targetHaloScale = spec.scale * 2.3;
        obj.targetDiscOpacity = spec.disc;
        obj.targetHaloOpacity = spec.halo;
        obj.labelMode = spec.label;
        obj.pickable = spec.pick;
      });
    }

    // Direct parents (one or several) stay in view behind and above the focus,
    // so jumping to a node never cuts its upstream lineage out of the diagram.
    const parents: StarObj[] = [];
    for (const relation of focus.node.parents) {
      const parent = objById.get(relation.id);
      if (!parent || parent === focus || parent.relDepth !== null) continue;
      if (parents.some((existing) => existing.node.id === parent.node.id)) continue;
      parents.push(parent);
    }
    const shownParents = parents.slice(0, narrow ? 3 : 4);
    shownParents.forEach((obj, index) => {
      const count = shownParents.length;
      const xStep = narrow ? 3.8 : 5.2;
      const yBase = narrow ? 10.6 : 11.8;
      obj.relDepth = -1;
      obj.labelMode = "parent";
      obj.pickable = true;
      obj.targetPos.set((index - (count - 1) / 2) * xStep, yBase + Math.sin(index * 2.1 + 1) * 0.12, -9);
      obj.targetScale = narrow ? 2.0 : 2.25;
      obj.targetHaloScale = obj.targetScale * 2.25;
      obj.targetDiscOpacity = 0.74;
      obj.targetHaloOpacity = 0.32;
    });
  };

  let focusTween: { start: number; fromPos: THREE.Vector3; toPos: THREE.Vector3; fromTarget: THREE.Vector3; toTarget: THREE.Vector3 } | null = null;
  const resetCamera = (): void => {
    if (reduced) {
      camera.position.copy(FRONT_POS);
      controls.target.copy(FRONT_TARGET);
      controls.update();
      focusTween = null;
      return;
    }
    focusTween = {
      start: performance.now(),
      fromPos: camera.position.clone(),
      toPos: FRONT_POS.clone(),
      fromTarget: controls.target.clone(),
      toTarget: FRONT_TARGET.clone(),
    };
  };
  const focusNode = (id: string, moveCamera: boolean): void => {
    if (!byId.has(id)) return;
    focusId = id;
    expanded.add(id);
    let parent = primaryParent.get(id) ?? null;
    let guard = 0;
    while (parent && guard < 100) {
      expanded.add(parent);
      parent = primaryParent.get(parent) ?? null;
      guard += 1;
    }
    stageTargets(id);
    const focus = objById.get(id);
    if (focus) openCard(focus);
    renderTreeState();
    const activeRow = treeRows.get(id)?.row;
    if (activeRow) activeRow.scrollIntoView({ block: "nearest" });
    if (moveCamera) resetCamera();
  };

  /* ------------------------------------------------------------ projections */
  const projected = new THREE.Vector3();
  let pickables: StarObj[] = [];
  const projectAll = (): void => {
    pickables = [];
    for (const obj of starObjs) {
      projected.copy(obj.curPos).project(camera);
      obj.sx = (projected.x * 0.5 + 0.5) * vw;
      obj.sy = (-projected.y * 0.5 + 0.5) * vh;
      obj.front = projected.z > -1 && projected.z < 1;
      if (obj.pickable && obj.relDepth !== null && obj.curDiscOpacity > 0.2 && obj.front) pickables.push(obj);
    }
  };
  const pick = (clientX: number, clientY: number, radius: number): StarObj | null => {
    const box = renderer.domElement.getBoundingClientRect();
    const x = clientX - box.left;
    const y = clientY - box.top;
    let best: StarObj | null = null;
    let bestScore = Number.POSITIVE_INFINITY;
    for (const obj of pickables) {
      const dx = obj.sx - x;
      const dy = obj.sy - y;
      const distance = Math.hypot(dx, dy);
      const limit = radius + (obj.relDepth === 0 ? 30 : 0);
      if (distance > limit) continue;
      const score = distance - (obj.relDepth === 0 ? 14 : 0);
      if (score < bestScore) {
        bestScore = score;
        best = obj;
      }
    }
    return best;
  };

  /* ------------------------------------------------------------------ labels */
  interface Rect {
    left: number;
    top: number;
    right: number;
    bottom: number;
  }
  const intersects = (a: Rect, b: Rect): boolean => a.left < b.right + 4 && a.right > b.left - 4 && a.top < b.bottom + 3 && a.bottom > b.top - 3;
  const hudRects = (): Rect[] => {
    const result: Rect[] = [];
    for (const selector of [".star-hero", ".star-card.is-open", ".star-tree:not(.is-closed)", ".star-legend", ".star-hint"]) {
      const el = document.querySelector(selector);
      if (!el) continue;
      const r = el.getBoundingClientRect();
      if (r.width > 0 && r.height > 0) result.push({ left: r.left, top: r.top, right: r.right, bottom: r.bottom });
    }
    return result;
  };
  const layoutLabels = (): void => {
    const blockers = hudRects();
    const candidates: { obj: StarObj; priority: number; forced: boolean }[] = [];
    for (const obj of starObjs) {
      if (obj.relDepth === null || obj.curDiscOpacity < 0.18) {
        obj.label.classList.remove("is-visible");
        continue;
      }
      const forced = obj === hovered;
      const rest = obj.labelMode === "focus" || obj.labelMode === "parent" || obj.labelMode === "child" || obj.labelMode === "grand";
      if (!forced && !rest) {
        obj.label.classList.remove("is-visible");
        continue;
      }
      if (!obj.front || obj.sx < -30 || obj.sx > vw + 30 || obj.sy < 40 || obj.sy > vh + 20) {
        obj.label.classList.remove("is-visible");
        continue;
      }
      const priority = obj.labelMode === "focus" ? 0 : forced ? 1 : obj.labelMode === "parent" ? 2 : obj.labelMode === "child" ? 3 : 4;
      candidates.push({ obj, priority, forced });
    }
    candidates.sort((a, b) => a.priority - b.priority);
    const placed: Rect[] = [];
    for (const { obj, forced } of candidates) {
      const isParent = obj.labelMode === "parent";
      const depth = obj.relDepth ?? 0;
      obj.label.classList.toggle("is-selected", depth === 0 && obj.labelMode === "focus");
      obj.label.classList.toggle("is-parent", isParent);
      obj.label.classList.toggle("is-depth1", depth === 1);
      obj.label.classList.toggle("is-depth2", depth === 2);
      obj.label.classList.toggle("is-depth3", depth >= 3);
      const name = shortName(obj.node);
      const charW = depth === 0 ? 7.6 : isParent ? 6.5 : depth === 1 ? 6.6 : depth === 2 ? 5.8 : 5.3;
      const width = Math.max(48, name.length * charW + 18);
      const height = depth === 0 ? 36 : isParent ? 29 : depth === 1 ? 30 : 24;
      let left = obj.sx + Math.min(72, 24 + (3 - Math.min(3, Math.max(0, depth))) * 8) + (depth === 0 ? 42 : 0);
      let top = obj.sy - height / 2;
      if (isParent) {
        left = obj.sx - width / 2;
        top = obj.sy + 33;
      }
      if (left + width > vw - 8) left = Math.max(8, obj.sx - width - 20);
      if (left < 8) left = 8;
      if (top < 64) top = 64;
      if (top + height > vh - 8) top = vh - height - 8;
      const rect: Rect = { left, top, right: left + width, bottom: top + height };
      const isFocus = obj.labelMode === "focus";
      if (!forced && !isFocus && (placed.some((other) => intersects(rect, other)) || blockers.some((blocker) => intersects(rect, blocker)))) {
        obj.label.classList.remove("is-visible");
        continue;
      }
      placed.push(rect);
      obj.label.classList.add("is-visible");
      obj.label.style.transform = `translate3d(${left.toFixed(1)}px, ${top.toFixed(1)}px, 0)`;
    }
  };

  /* ---------------------------------------------------------------- pointers */
  const interactive = renderer.domElement;
  let pointerDown: { x: number; y: number; t: number } | null = null;
  let hoverRaf = 0;
  const setHovered = (hit: StarObj | null): void => {
    if (hovered === hit) return;
    hovered = hit;
    canvasHost.classList.toggle("is-pointing", Boolean(hit));
  };
  controls.addEventListener("start", () => {
    focusTween = null;
  });
  interactive.addEventListener("pointerdown", (event) => {
    focusTween = null;
    pointerDown = { x: event.clientX, y: event.clientY, t: performance.now() };
    canvasHost.classList.add("is-dragging");
  });
  const endPointer = (event: PointerEvent): void => {
    canvasHost.classList.remove("is-dragging");
    const down = pointerDown;
    pointerDown = null;
    if (!down) return;
    const moved = Math.hypot(event.clientX - down.x, event.clientY - down.y);
    if (moved > 7 || performance.now() - down.t > 650) return;
    const hit = pick(event.clientX, event.clientY, event.pointerType === "touch" ? 40 : 28);
    if (hit) focusNode(hit.node.id, true);
  };
  interactive.addEventListener("pointerup", endPointer);
  interactive.addEventListener("pointercancel", () => {
    pointerDown = null;
    canvasHost.classList.remove("is-dragging");
  });
  interactive.addEventListener("pointermove", (event) => {
    if (event.pointerType !== "mouse" || event.buttons !== 0) return;
    if (hoverRaf) return;
    hoverRaf = requestAnimationFrame(() => {
      hoverRaf = 0;
      setHovered(pick(event.clientX, event.clientY, 24));
    });
  });
  interactive.addEventListener("pointerleave", () => setHovered(null));
  window.addEventListener("keydown", (event) => {
    if (event.key !== "Escape") return;
    if (treeOpen && window.innerWidth <= 860) setTreeOpen(false);
    else closeCard();
  });

  /* -------------------------------------------------------------------- loop */
  let lastTime = performance.now();
  let elapsed = 0;
  const updateEdges = (delta: number): void => {
    const ease = 1 - Math.pow(0.001, delta);
    for (const edge of edgeLines) {
      const a = objById.get(edge.from);
      const b = objById.get(edge.to);
      const active = Boolean(a && b && a.relDepth !== null && b.relDepth !== null && b.relDepth <= 4);
      const upstream = edge.to === focusId && a?.relDepth === -1 && b?.relDepth === 0;
      const targetOpacity = active
        ? upstream
          ? 0.52
          : edge.from === focusId
            ? 0.62
            : Math.max(0.06, 0.34 - (b?.relDepth ?? 0) * 0.07)
        : 0;
      edge.curOpacity += (targetOpacity - edge.curOpacity) * ease;
      edge.line.visible = edge.curOpacity > 0.015;
      edge.material.opacity = edge.curOpacity;
      if (!active || !a || !b) continue;
      const p0 = a.curPos;
      const p1 = b.curPos;
      const dist = p0.distanceTo(p1);
      const control = p0.clone().add(p1).multiplyScalar(0.5);
      control.y += 0.7 + dist * 0.06 + ((edge.seed % 5) - 2) * 0.2;
      const arr = edge.positions;
      for (let i = 0; i <= SEGMENTS; i += 1) {
        const t = i / SEGMENTS;
        const inv = 1 - t;
        arr[i * 3] = inv * inv * p0.x + 2 * inv * t * control.x + t * t * p1.x;
        arr[i * 3 + 1] = inv * inv * p0.y + 2 * inv * t * control.y + t * t * p1.y;
        arr[i * 3 + 2] = inv * inv * p0.z + 2 * inv * t * control.z + t * t * p1.z;
      }
      edge.geometry.attributes.position.needsUpdate = true;
    }
  };
  const animate = (now: number): void => {
    requestAnimationFrame(animate);
    if (document.hidden) return;
    const delta = Math.min(0.05, (now - lastTime) / 1000);
    lastTime = now;
    elapsed += delta;
    if (focusTween) {
      const t = Math.min(1, (now - focusTween.start) / 700);
      const ease = 1 - Math.pow(1 - t, 3);
      camera.position.lerpVectors(focusTween.fromPos, focusTween.toPos, ease);
      controls.target.lerpVectors(focusTween.fromTarget, focusTween.toTarget, ease);
      if (t >= 1) focusTween = null;
    }
    const ease = 1 - Math.pow(0.0015, delta);
    starObjs.forEach((obj, index) => {
      obj.curPos.lerp(obj.targetPos, ease);
      obj.curScale += (obj.targetScale - obj.curScale) * ease;
      obj.curHaloScale += (obj.targetHaloScale - obj.curHaloScale) * ease;
      obj.curDiscOpacity += (obj.targetDiscOpacity - obj.curDiscOpacity) * ease;
      obj.curHaloOpacity += (obj.targetHaloOpacity - obj.curHaloOpacity) * ease;
      const pulse = obj.relDepth === 0 ? 1 + Math.sin(elapsed * 1.6 + index) * 0.025 : 1;
      obj.disc.position.copy(obj.curPos);
      obj.halo.position.copy(obj.curPos);
      obj.disc.scale.setScalar(obj.curScale);
      obj.halo.scale.setScalar(obj.curHaloScale * pulse);
      (obj.disc.material as THREE.SpriteMaterial).opacity = obj.curDiscOpacity;
      (obj.halo.material as THREE.SpriteMaterial).opacity = obj.curHaloOpacity;
      obj.disc.visible = obj.curDiscOpacity > 0.01;
      obj.halo.visible = obj.curHaloOpacity > 0.01;
    });
    bgStars.rotation.y += delta * 0.004;
    updateEdges(delta);
    controls.update();
    renderer.render(scene, camera);
    projectAll();
    layoutLabels();
  };

  // Init: Linux is the root focus; desktop opens the lineage sidebar.
  setTreeOpen(treeOpen);
  focusNode(rootNode.id, false);
  renderer.render(scene, camera);
  projectAll();
  layoutLabels();
  requestAnimationFrame(animate);
  requestAnimationFrame(() => {
    loadingEl?.classList.add("is-done");
    root.setAttribute("aria-busy", "false");
  });
}
