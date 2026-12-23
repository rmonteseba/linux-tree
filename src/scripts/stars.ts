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
  radius: number;
}
interface EdgeLine {
  from: string;
  to: string;
  path: SVGPathElement;
  arrow: SVGPathElement;
  color: string;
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
    const { ctx } = makeCanvas(24);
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
      radius: 0,
    };
    starObjs.push(obj);
    objById.set(node.id, obj);
  });

  // Connectors live in a crisp SVG overlay on top of the WebGL canvas: solid
  // cream line + arrow for the parent, dashed era-colour line + arrow for
  // direct children. Positions come from the same projections as the labels.
  const SVG_NS = "http://www.w3.org/2000/svg";
  const edgeSvg = document.getElementById("star-edges") as unknown as SVGSVGElement | null;
  const edgeLines: EdgeLine[] = [];
  let edgeSeed = 0;
  if (edgeSvg) {
    for (const node of nodes) {
      for (const parent of node.parents) {
        if (!byId.has(parent.id)) continue;
        edgeSeed += 1;
        const path = document.createElementNS(SVG_NS, "path");
        path.setAttribute("fill", "none");
        path.setAttribute("stroke-linecap", "round");
        path.style.display = "none";
        const arrow = document.createElementNS(SVG_NS, "path");
        arrow.setAttribute("fill", "none");
        arrow.style.display = "none";
        edgeSvg.append(path, arrow);
        edgeLines.push({ from: parent.id, to: node.id, path, arrow, color: eraFor(node.born).hex, seed: edgeSeed, curOpacity: 0 });
      }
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
    edgeSvg?.setAttribute("viewBox", `0 0 ${vw} ${vh}`);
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
  treeRoot?.addEventListener("click", () => focusNode(rootNode.id));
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
    nodeBtn.addEventListener("click", () => focusNode(id));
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
    linkEl.setAttribute("href", `${lang === "en" ? "/en/distro/" : "/distro/"}${node.id}/`);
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
  // Screen-space anchors keep the diagram readable at every viewport: parents
  // above, focus in the middle, direct children below. Grandchildren and deeper
  // generations stay in the lineage tree instead of crowding the stage.
  const designCamera = camera.clone();
  const screenPoint = (nx: number, ny: number, z: number): THREE.Vector3 => {
    const nearPoint = new THREE.Vector3(nx * 2 - 1, 1 - ny * 2, -1).unproject(designCamera);
    const farPoint = new THREE.Vector3(nx * 2 - 1, 1 - ny * 2, 1).unproject(designCamera);
    const direction = farPoint.sub(nearPoint);
    const t = (z - nearPoint.z) / direction.z;
    return nearPoint.add(direction.multiplyScalar(t));
  };
  const stageTargets = (id: string): void => {
    const narrow = vw / vh < 0.82;
    designCamera.fov = camera.fov;
    designCamera.near = camera.near;
    designCamera.far = camera.far;
    designCamera.aspect = vw / vh;
    designCamera.position.copy(FRONT_POS);
    designCamera.up.set(0, 1, 0);
    designCamera.lookAt(FRONT_TARGET);
    designCamera.updateProjectionMatrix();
    designCamera.updateMatrixWorld();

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
    focus.targetPos.copy(screenPoint(0.5, narrow ? 0.385 : 0.39, 8));
    focus.targetScale = narrow ? 4.4 : 5.8;
    focus.targetHaloScale = focus.targetScale * 2.45;
    focus.targetDiscOpacity = 1;
    focus.targetHaloOpacity = 0.85;
    focus.labelMode = "focus";
    focus.pickable = true;

    // Direct children only: majors first, then oldest; the rest stay one click
    // away in the lineage tree.
    const kidObjs = (childrenMap.get(id) ?? [])
      .map((childId) => objById.get(childId))
      .filter((obj): obj is StarObj => Boolean(obj));
    const priority = [...kidObjs].sort(
      (a, b) => Number(Boolean(b.node.major)) - Number(Boolean(a.node.major)) || a.node.born - b.node.born,
    );
    const shownKids = priority.slice(0, narrow ? 3 : 8);
    shownKids.forEach((obj, index) => {
      let nx = 0.5;
      let ny = 0.6;
      let z = -4;
      if (narrow) {
        const total = shownKids.length;
        if (total === 1) {
          nx = 0.5;
          ny = 0.55;
        } else if (total === 2) {
          nx = index === 0 ? 0.28 : 0.72;
          ny = 0.53;
        } else {
          nx = 0.5 + (index - 1) * 0.3;
          ny = 0.54;
        }
        z = -3;
      } else {
        const cols = Math.max(1, Math.min(4, shownKids.length));
        const row = Math.floor(index / cols);
        const col = index % cols;
        const inRow = Math.min(cols, shownKids.length - row * cols);
        const colStep = cols <= 2 ? 0.17 : cols === 3 ? 0.125 : 0.098;
        nx = 0.5 + (col - (inRow - 1) / 2) * colStep;
        ny = row === 0 ? 0.6 : 0.705;
        z = -4 - row * 1.2;
      }
      obj.relDepth = 1;
      obj.labelMode = "child";
      obj.pickable = true;
      obj.targetPos.copy(screenPoint(nx, ny, z));
      obj.targetScale = narrow ? 2.25 : 2.6;
      obj.targetHaloScale = obj.targetScale * 2.3;
      obj.targetDiscOpacity = 0.86;
      obj.targetHaloOpacity = 0.46;
    });

    // Direct parents sit above the focus so the diagram never cuts upstream.
    const parentObjs: StarObj[] = [];
    for (const relation of focus.node.parents) {
      const parent = objById.get(relation.id);
      if (!parent || parent === focus || parent.relDepth !== null) continue;
      if (parentObjs.some((existing) => existing.node.id === parent.node.id)) continue;
      parentObjs.push(parent);
    }
    const shownParents = parentObjs.slice(0, narrow ? 3 : 4);
    const parentCount = shownParents.length;
    const parentStep = narrow ? (parentCount <= 2 ? 0.36 : 0.27) : parentCount <= 2 ? 0.13 : 0.09;
    shownParents.forEach((obj, index) => {
      const nx = 0.5 + (index - (parentCount - 1) / 2) * parentStep;
      obj.relDepth = -1;
      obj.labelMode = "parent";
      obj.pickable = true;
      obj.targetPos.copy(screenPoint(nx, narrow ? 0.19 : 0.175, -7));
      obj.targetScale = narrow ? 2.0 : 2.25;
      obj.targetHaloScale = obj.targetScale * 2.25;
      obj.targetDiscOpacity = 0.8;
      obj.targetHaloOpacity = 0.34;
    });
  };

  // Selecting a star re-stages the lineage in place but never moves the camera:
  // whatever orbit/zoom the visitor chose is preserved.
  const focusNode = (id: string): void => {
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
    const url = new URL(window.location.href);
    if (id === rootNode.id) url.searchParams.delete("node");
    else url.searchParams.set("node", id);
    window.history.replaceState(null, "", `${url.pathname}${url.search}${url.hash}`);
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
      const distance = camera.position.distanceTo(obj.curPos);
      const tanHalfFov = Math.tan(THREE.MathUtils.degToRad(camera.fov / 2));
      obj.radius = (obj.curScale * vh) / (4 * Math.max(0.1, distance) * tanHalfFov);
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
      // Measure the visible hero copy, not its empty padding box, so a parent
      // label right below the headline is not hidden on phones.
      const rects = selector === ".star-hero" ? Array.from(el.children).map((child) => child.getBoundingClientRect()) : [el.getBoundingClientRect()];
      for (const r of rects) {
        if (r.width > 0 && r.height > 0) result.push({ left: r.left, top: r.top, right: r.right, bottom: r.bottom });
      }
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
    const compact = vw <= 640;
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
      const offset = Math.min(72, 24 + (3 - Math.min(3, Math.max(0, depth))) * 8);
      const raw: { left: number; top: number }[] = [];
      if (isParent) {
        raw.push(
          { left: obj.sx - width / 2, top: obj.sy + 33 },
          { left: obj.sx + 30, top: obj.sy - height / 2 },
          { left: obj.sx - width - 30, top: obj.sy - height / 2 },
          { left: obj.sx - width / 2, top: obj.sy - height - 28 },
        );
      } else if (depth === 0) {
        raw.push(
          { left: obj.sx + 90, top: obj.sy - height / 2 },
          { left: obj.sx - width - 42, top: obj.sy - height / 2 },
          { left: obj.sx - width / 2, top: obj.sy + 62 },
          { left: obj.sx - width / 2, top: obj.sy - height - 62 },
        );
      } else if (compact) {
        raw.push(
          { left: obj.sx - width / 2, top: obj.sy + 24 },
          { left: obj.sx - width / 2, top: obj.sy - height - 24 },
          { left: obj.sx + offset, top: obj.sy - height / 2 },
          { left: obj.sx - width - offset, top: obj.sy - height / 2 },
        );
      } else {
        raw.push(
          { left: obj.sx + offset, top: obj.sy - height / 2 },
          { left: obj.sx - width - offset, top: obj.sy - height / 2 },
          { left: obj.sx - width / 2, top: obj.sy + 24 },
          { left: obj.sx - width / 2, top: obj.sy - height - 24 },
        );
      }
      const isFocus = obj.labelMode === "focus";
      let chosen: { left: number; top: number; rect: Rect } | null = null;
      for (const pos of raw) {
        let left = pos.left;
        let top = pos.top;
        if (isFocus || forced) {
          left = Math.max(8, Math.min(vw - width - 8, left));
          top = Math.max(64, Math.min(vh - height - 8, top));
        } else if (left < 8 || left + width > vw - 8 || top < 64 || top + height > vh - 8) {
          continue;
        }
        const rect: Rect = { left, top, right: left + width, bottom: top + height };
        if (forced || isFocus || (!placed.some((other) => intersects(rect, other)) && !blockers.some((blocker) => intersects(rect, blocker)))) {
          chosen = { left, top, rect };
          break;
        }
      }
      if (!chosen) {
        obj.label.classList.remove("is-visible");
        continue;
      }
      placed.push(chosen.rect);
      obj.label.classList.add("is-visible");
      obj.label.style.transform = `translate3d(${chosen.left.toFixed(1)}px, ${chosen.top.toFixed(1)}px, 0)`;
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
  interactive.addEventListener("pointerdown", (event) => {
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
    if (hit) focusNode(hit.node.id);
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
  const CREAM_HEX = "#F5F2EA";
  const hideEdge = (edge: EdgeLine): void => {
    edge.path.style.display = "none";
    edge.arrow.style.display = "none";
  };
  const updateEdges = (delta: number): void => {
    const ease = 1 - Math.pow(0.001, delta);
    for (const edge of edgeLines) {
      const a = objById.get(edge.from);
      const b = objById.get(edge.to);
      if (!a || !b) continue;
      const visible = Boolean(
        a.front &&
          b.front &&
          a.relDepth !== null &&
          b.relDepth !== null &&
          b.relDepth <= 2 &&
          a.targetDiscOpacity > 0.02 &&
          b.targetDiscOpacity > 0.02,
      );
      const upstream = edge.to === focusId && a.relDepth === -1 && b.relDepth === 0;
      const directChild = edge.from === focusId && b.relDepth === 1;
      const targetOpacity = visible ? (upstream ? 1 : directChild ? 0.95 : 0) : 0;
      edge.curOpacity += (targetOpacity - edge.curOpacity) * ease;
      const op = Math.min(1, edge.curOpacity);
      const dx = b.sx - a.sx;
      const dy = b.sy - a.sy;
      const len = Math.hypot(dx, dy);
      if (!visible || op < 0.025 || len < 12) {
        hideEdge(edge);
        continue;
      }
      const ux = dx / len;
      const uy = dy / len;
      const startPad = Math.min(len * 0.35, a.radius * 0.94);
      const endPad = Math.min(len * 0.35, b.radius * 1.02);
      if (len < startPad + endPad + 14) {
        hideEdge(edge);
        continue;
      }
      const x1 = a.sx + ux * startPad;
      const y1 = a.sy + uy * startPad;
      const x2 = b.sx - ux * endPad;
      const y2 = b.sy - uy * endPad;
      let cx = (x1 + x2) / 2;
      let cy = (y1 + y2) / 2;
      if (!upstream) {
        const bend = Math.min(38, len * 0.13) * (edge.seed % 2 === 0 ? 1 : -1);
        cx += -uy * bend;
        cy += ux * bend;
      }
      const stroke = upstream ? CREAM_HEX : edge.color;
      edge.path.setAttribute(
        "d",
        `M ${x1.toFixed(1)} ${y1.toFixed(1)} Q ${cx.toFixed(1)} ${cy.toFixed(1)} ${x2.toFixed(1)} ${y2.toFixed(1)}`,
      );
      edge.path.setAttribute("stroke", stroke);
      edge.path.setAttribute("stroke-width", upstream ? "2.6" : "2.1");
      edge.path.setAttribute("stroke-dasharray", upstream ? "none" : "8 6");
      edge.path.setAttribute("opacity", op.toFixed(3));
      edge.path.style.display = "block";

      let tx = x2 - cx;
      let ty = y2 - cy;
      const tl = Math.hypot(tx, ty) || 1;
      tx /= tl;
      ty /= tl;
      const size = upstream ? 12 : 10;
      const baseX = x2 - tx * size;
      const baseY = y2 - ty * size;
      const nx = -ty;
      const ny = tx;
      edge.arrow.setAttribute(
        "d",
        `M ${x2.toFixed(1)} ${y2.toFixed(1)} L ${(baseX + nx * size * 0.55).toFixed(1)} ${(baseY + ny * size * 0.55).toFixed(1)} L ${(baseX - nx * size * 0.55).toFixed(1)} ${(baseY - ny * size * 0.55).toFixed(1)} Z`,
      );
      edge.arrow.setAttribute("fill", stroke);
      edge.arrow.setAttribute("opacity", op.toFixed(3));
      edge.arrow.style.display = "block";
    }
  };
  const animate = (now: number): void => {
    requestAnimationFrame(animate);
    if (document.hidden) return;
    const delta = Math.min(0.05, (now - lastTime) / 1000);
    lastTime = now;
    elapsed += delta;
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
    controls.update();
    renderer.render(scene, camera);
    projectAll();
    updateEdges(delta);
    layoutLabels();
  };

  // Init: a ?node=<id> deep link wins; otherwise Linux is the root focus.
  setTreeOpen(treeOpen);
  const requestedId = new URLSearchParams(window.location.search).get("node");
  const initialId = requestedId && byId.has(requestedId) ? requestedId : rootNode.id;
  focusNode(initialId);
  renderer.render(scene, camera);
  projectAll();
  updateEdges(0.05);
  layoutLabels();
  requestAnimationFrame(animate);
  requestAnimationFrame(() => {
    loadingEl?.classList.add("is-done");
    root.setAttribute("aria-busy", "false");
  });
}
