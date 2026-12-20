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
  official?: string | null;
  wikipedia?: string | null;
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
interface StarObj {
  node: RegistryNode;
  pos: THREE.Vector3;
  disc: THREE.Sprite;
  halo: THREE.Sprite;
  label: HTMLElement;
  baseDisc: number;
  baseHalo: number;
  era: EraDef;
  sx: number;
  sy: number;
  front: boolean;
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
  if (!canvasHost || !labelsEl || !cardEl || !closeBtn) return;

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
  const FAMILY_ORDER = ["debian", "redhat", "suse", "slackware", "arch", "gentoo", "independent", "embedded"];
  const eraFor = (year: number): EraDef =>
    ERAS.find((era) => year >= era.from && year <= era.to) ?? ERAS[ERAS.length - 1];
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
  scene.fog = new THREE.FogExp2(0x03050b, 0.0115);
  const camera = new THREE.PerspectiveCamera(52, 1, 0.1, 500);
  const HOME_POS = new THREE.Vector3(-4, 8.5, 52);
  const INTRO_POS = new THREE.Vector3(-4, 24, 96);
  camera.position.copy(reduced ? HOME_POS : INTRO_POS);

  const controls = new OrbitControls(camera, renderer.domElement);
  controls.enableDamping = !reduced;
  controls.dampingFactor = 0.07;
  controls.rotateSpeed = 0.55;
  controls.zoomSpeed = 0.75;
  controls.panSpeed = 0.7;
  controls.minDistance = 4.5;
  controls.maxDistance = 82;
  controls.target.set(-4, 0.5, 0);
  controls.update();

  /* ---------------------------------------------------------------- layout */
  const posById = new Map<string, THREE.Vector3>();
  const rootNode = nodes.find((node) => node.family === "root") ?? nodes[0];
  const depths = new Map<string, number>([[rootNode.id, 0]]);
  for (let pass = 0; pass < nodes.length; pass += 1) {
    let changed = false;
    for (const node of nodes) {
      for (const parent of node.parents) {
        const d = depths.get(parent.id);
        if (d === undefined) continue;
        const current = depths.get(node.id);
        if (current === undefined || d + 1 < current) {
          depths.set(node.id, d + 1);
          changed = true;
        }
      }
    }
    if (!changed) break;
  }
  const families = FAMILY_ORDER.filter((family) => nodes.some((node) => node.family === family));
  // Families fan out in front of the camera (about 150 degrees) instead of a
  // full ring, so far clusters never project on top of near ones.
  const sector = (family: string): number => {
    const index = Math.max(0, families.indexOf(family));
    const t = families.length <= 1 ? 0.5 : index / (families.length - 1);
    return -1.32 + t * 2.64;
  };
  const perFamilyIndex = new Map<string, number>();
  const familyCounts = new Map<string, number>();
  for (const node of nodes) familyCounts.set(node.family, (familyCounts.get(node.family) ?? 0) + 1);
  for (const node of nodes) {
    if (node.id === rootNode.id) {
      posById.set(node.id, new THREE.Vector3(0, 0, 0));
      continue;
    }
    const depth = depths.get(node.id) ?? 1;
    const slot = perFamilyIndex.get(node.family) ?? 0;
    perFamilyIndex.set(node.family, slot + 1);
    const count = Math.max(1, familyCounts.get(node.family) ?? 1);
    const age = ((node.born - 1991) / 35 - 0.5) * 0.64;
    const spread = (slot / Math.max(1, count - 1) - 0.5) * 0.28;
    const angle = sector(node.family) + age + spread + Math.sin(depth * 1.9 + slot) * 0.045;
    const radius = 8.6 + depth * 3.15 + (node.born - 1991) * 0.085 + (slot % 3) * 0.7;
    const y =
      Math.sin((node.born - 1991) * 0.44 + slot * 1.35 + sector(node.family)) * (2.3 + depth * 0.62) +
      (depth - 2) * 0.45;
    posById.set(node.id, new THREE.Vector3(Math.sin(angle) * radius, y, Math.cos(angle) * radius));
  }

  /* --------------------------------------------------------------- textures */
  const makeCanvas = (size: number): { canvas: HTMLCanvasElement; ctx: CanvasRenderingContext2D } => {
    const canvas = document.createElement("canvas");
    canvas.width = size;
    canvas.height = size;
    const ctx = canvas.getContext("2d") as CanvasRenderingContext2D;
    return { canvas, ctx };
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
  const discTexture = (node: RegistryNode, era: EraDef, logo: HTMLImageElement | null): THREE.CanvasTexture => {
    const { canvas, ctx } = makeCanvas(192);
    ctx.clearRect(0, 0, 192, 192);
    ctx.strokeStyle = "rgba(245,242,234,0.42)";
    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.arc(96, 96, 86, 0, Math.PI * 2);
    ctx.stroke();
    ctx.strokeStyle = "rgba(245,242,234,0.14)";
    ctx.lineWidth = 1.5;
    ctx.beginPath();
    ctx.arc(96, 96, 76, 0, Math.PI * 2);
    ctx.stroke();
    ctx.fillStyle = "rgba(17,23,38,0.95)";
    ctx.beginPath();
    ctx.arc(96, 96, 64, 0, Math.PI * 2);
    ctx.fill();
    ctx.strokeStyle = rgba(era.hex, 0.82);
    ctx.lineWidth = 2.5;
    ctx.beginPath();
    ctx.arc(96, 96, 64, 0, Math.PI * 2);
    ctx.stroke();
    ctx.save();
    ctx.beginPath();
    ctx.arc(96, 96, 58, 0, Math.PI * 2);
    ctx.clip();
    const halo = ctx.createRadialGradient(96, 96, 8, 96, 96, 58);
    halo.addColorStop(0, rgba(era.hex, 0.16));
    halo.addColorStop(1, rgba(era.hex, 0));
    ctx.fillStyle = halo;
    ctx.fillRect(30, 30, 132, 132);
    if (logo && logo.naturalWidth > 0 && logo.naturalHeight > 0) {
      const maxSide = 78;
      const scale = Math.min(maxSide / logo.naturalWidth, maxSide / logo.naturalHeight);
      const w = logo.naturalWidth * scale;
      const h = logo.naturalHeight * scale;
      ctx.drawImage(logo, 96 - w / 2, 96 - h / 2, w, h);
    } else {
      ctx.fillStyle = "#F5F2EA";
      ctx.font = "600 42px 'Space Grotesk', sans-serif";
      ctx.textAlign = "center";
      ctx.textBaseline = "middle";
      ctx.fillText(shortName(node).slice(0, 2).toUpperCase(), 96, 99);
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
  nodes.forEach((node, index) => {
    const era = eraFor(node.born);
    const pos = posById.get(node.id) ?? new THREE.Vector3(0, 0, 0);
    const size = node.id === rootNode.id ? 4.1 : node.major ? 2.95 : node.status === "archived" ? 2.0 : 2.35;
    const halo = new THREE.Sprite(
      new THREE.SpriteMaterial({
        map: glowTexture(era),
        color: 0xffffff,
        transparent: true,
        blending: THREE.AdditiveBlending,
        depthWrite: false,
        opacity: node.status === "archived" ? 0.45 : 0.72,
      }),
    );
    halo.position.copy(pos);
    halo.scale.setScalar(size * 2.45);
    halo.renderOrder = 1;
    const disc = new THREE.Sprite(
      new THREE.SpriteMaterial({
        map: discTexture(node, era, logos[index] ?? null),
        transparent: true,
        depthWrite: false,
        opacity: node.status === "archived" ? 0.72 : 1,
      }),
    );
    disc.position.copy(pos);
    disc.scale.setScalar(size);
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

    starObjs.push({
      node,
      pos,
      disc,
      halo,
      label,
      baseDisc: size,
      baseHalo: size * 2.45,
      era,
      sx: 0,
      sy: 0,
      front: false,
    });
  });

  /* ------------------------------------------------------------ edges + sky */
  const edgeGroup = new THREE.Group();
  const highlightGroup = new THREE.Group();
  scene.add(edgeGroup, highlightGroup);
  interface EdgeDef {
    from: string;
    to: string;
    type: string;
    points: THREE.Vector3[];
  }
  const edges: EdgeDef[] = [];
  const buildEdgePoints = (a: THREE.Vector3, b: THREE.Vector3, seed: number): THREE.Vector3[] => {
    const mid = a.clone().add(b).multiplyScalar(0.5);
    const dist = a.distanceTo(b);
    const control = mid
      .clone()
      .add(new THREE.Vector3(0, 0.9 + dist * 0.055 + ((seed % 5) - 2) * 0.22, 0))
      .add(mid.clone().normalize().multiplyScalar(0.9));
    const curve = new THREE.QuadraticBezierCurve3(a, control, b);
    return curve.getPoints(16);
  };
  nodes.forEach((node, index) => {
    for (const parent of node.parents) {
      const from = posById.get(parent.id);
      const to = posById.get(node.id);
      if (!from || !to) continue;
      const points = buildEdgePoints(from, to, index);
      edges.push({ from: parent.id, to: node.id, type: parent.type, points });
      const era = eraFor(node.born);
      const geometry = new THREE.BufferGeometry().setFromPoints(points);
      const material = new THREE.LineBasicMaterial({
        color: era.color,
        transparent: true,
        opacity: parent.type === "kernel" ? 0.2 : 0.38,
        blending: THREE.AdditiveBlending,
        depthWrite: false,
      });
      edgeGroup.add(new THREE.Line(geometry, material));
    }
  });

  // Distant background stars.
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
    const r = 58 + rand() * 110;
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

  /* --------------------------------------------------------------- selection */
  let selected: StarObj | null = null;
  let hovered: StarObj | null = null;
  const selectedPath = new Set<string>();
  const baseHaloOpacity = new Map<StarObj, number>();
  const baseHaloScale = new Map<StarObj, number>();
  starObjs.forEach((obj) => {
    const mat = obj.halo.material as THREE.SpriteMaterial;
    baseHaloOpacity.set(obj, mat.opacity);
    baseHaloScale.set(obj, obj.baseHalo);
  });

  const closeCard = (): void => {
    selected = null;
    selectedPath.clear();
    cardEl.classList.remove("is-open");
    cardEl.setAttribute("aria-hidden", "true");
    highlightGroup.clear();
    for (const obj of starObjs) {
      const mat = obj.halo.material as THREE.SpriteMaterial;
      mat.opacity = baseHaloOpacity.get(obj) ?? 0.9;
      obj.halo.scale.setScalar(baseHaloScale.get(obj) ?? obj.baseHalo);
    }
  };
  closeBtn.addEventListener("click", closeCard);

  let focusTween: {
    start: number;
    fromPos: THREE.Vector3;
    toPos: THREE.Vector3;
    fromTarget: THREE.Vector3;
    toTarget: THREE.Vector3;
  } | null = null;

  const focusOn = (pos: THREE.Vector3): void => {
    const fromTarget = controls.target.clone();
    const toTarget = pos.clone();
    const delta = toTarget.clone().sub(fromTarget);
    const fromPos = camera.position.clone();
    const toPos = fromPos.clone().add(delta);
    if (reduced) {
      controls.target.copy(toTarget);
      camera.position.copy(toPos);
      controls.update();
      return;
    }
    focusTween = { start: performance.now(), fromPos, toPos, fromTarget, toTarget };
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

  const selectNode = (obj: StarObj, moveCamera: boolean): void => {
    selected = obj;
    selectedPath.clear();
    let cursor: RegistryNode | undefined = obj.node;
    const seen = new Set<string>();
    while (cursor && !seen.has(cursor.id)) {
      seen.add(cursor.id);
      selectedPath.add(cursor.id);
      if (cursor.family === "root" || cursor.parents.length === 0) break;
      cursor = nodes.find((candidate) => candidate.id === cursor?.parents[0]?.id);
    }
    highlightGroup.clear();
    const pathSet = selectedPath;
    edges.forEach((edge, index) => {
      const isIncident = edge.to === obj.node.id || edge.from === obj.node.id;
      const isPath = pathSet.has(edge.to) && pathSet.has(edge.from);
      if (!isIncident && !isPath) return;
      const geometry = new THREE.BufferGeometry().setFromPoints(edge.points);
      const material = new THREE.LineBasicMaterial({
        color: edge.to === obj.node.id ? obj.era.color : 0xf5f2ea,
        transparent: true,
        opacity: isPath ? 0.95 : 0.75,
        blending: THREE.AdditiveBlending,
        depthWrite: false,
      });
      const line = new THREE.Line(geometry, material);
      line.userData.edgeIndex = index;
      highlightGroup.add(line);
    });
    for (const star of starObjs) {
      const mat = star.halo.material as THREE.SpriteMaterial;
      const onPath = pathSet.has(star.node.id);
      const base = baseHaloOpacity.get(star) ?? 0.9;
      mat.opacity = onPath ? Math.min(1, base + 0.25) : base;
      const scale = (baseHaloScale.get(star) ?? star.baseHalo) * (onPath ? 1.28 : 1);
      star.halo.scale.setScalar(scale);
    }
    fillCard(obj);
    cardEl.classList.add("is-open");
    cardEl.setAttribute("aria-hidden", "false");
    if (moveCamera) focusOn(obj.pos);
  };

  /* ------------------------------------------------------------ projections */
  const projected = new THREE.Vector3();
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
  const resizeObserver = new ResizeObserver(setSize);
  resizeObserver.observe(canvasHost);

  const projectAll = (): void => {
    for (const obj of starObjs) {
      projected.copy(obj.pos).project(camera);
      obj.sx = (projected.x * 0.5 + 0.5) * vw;
      obj.sy = (-projected.y * 0.5 + 0.5) * vh;
      obj.front = projected.z > -1 && projected.z < 1;
    }
  };
  const pick = (clientX: number, clientY: number, radius: number): StarObj | null => {
    const box = renderer.domElement.getBoundingClientRect();
    const x = clientX - box.left;
    const y = clientY - box.top;
    let best: StarObj | null = null;
    let bestScore = Number.POSITIVE_INFINITY;
    for (const obj of starObjs) {
      if (!obj.front) continue;
      const dx = obj.sx - x;
      const dy = obj.sy - y;
      const distance = Math.hypot(dx, dy);
      const limit = radius + (obj.node.major ? 6 : 0);
      if (distance > limit) continue;
      const score = distance - (obj.node.major ? 5 : 0) - (obj.node.id === rootNode.id ? 4 : 0);
      if (score < bestScore) {
        bestScore = score;
        best = obj;
      }
    }
    return best;
  };

  /* ------------------------------------------------------------------ labels */
  interface LabelRect {
    left: number;
    top: number;
    right: number;
    bottom: number;
  }
  const intersects = (a: LabelRect, b: LabelRect): boolean =>
    a.left < b.right + 4 && a.right > b.left - 4 && a.top < b.bottom + 3 && a.bottom > b.top - 3;

  const layoutLabels = (): void => {
    const candidates: { obj: StarObj; priority: number }[] = [];
    for (const obj of starObjs) {
      const forced = obj === selected || obj === hovered;
      const base = obj.node.id === rootNode.id || obj.node.major;
      if (!forced && !base) {
        obj.label.classList.remove("is-visible");
        continue;
      }
      if (!obj.front || obj.sx < -20 || obj.sx > vw + 20 || obj.sy < 40 || obj.sy > vh + 20) {
        obj.label.classList.remove("is-visible");
        continue;
      }
      const priority = obj === selected ? 0 : obj === hovered ? 1 : obj.node.id === rootNode.id ? 2 : 3;
      candidates.push({ obj, priority });
    }
    candidates.sort((a, b) => a.priority - b.priority);
    const placed: LabelRect[] = [];
    for (const { obj } of candidates) {
      const name = shortName(obj.node);
      const width = Math.max(54, name.length * 6.8 + 18);
      const height = 30;
      let left = obj.sx + 15;
      let top = obj.sy - 17;
      if (left + width > vw - 8) left = obj.sx - width - 15;
      if (top < 62) top = 62;
      if (top + height > vh - 8) top = vh - height - 8;
      const rect: LabelRect = { left, top, right: left + width, bottom: top + height };
      const isForced = obj === selected || obj === hovered;
      if (!isForced && placed.some((other) => intersects(rect, other))) {
        obj.label.classList.remove("is-visible");
        continue;
      }
      placed.push(rect);
      obj.label.classList.toggle("is-selected", obj === selected);
      obj.label.classList.add("is-visible");
      obj.label.style.transform = `translate3d(${left.toFixed(1)}px, ${top.toFixed(1)}px, 0)`;
    }
  };

  /* ---------------------------------------------------------------- pointers */
  const interactive = renderer.domElement;
  let pointerDown: { x: number; y: number; t: number } | null = null;
  let introActive = !reduced;
  const introStart = performance.now();
  let hoverRaf = 0;

  const setHovered = (hit: StarObj | null): void => {
    if (hovered === hit) return;
    hovered = hit;
    canvasHost.classList.toggle("is-pointing", Boolean(hit));
  };
  controls.addEventListener("start", () => {
    introActive = false;
    focusTween = null;
  });
  interactive.addEventListener("pointerdown", (event) => {
    introActive = false;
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
    const hit = pick(event.clientX, event.clientY, event.pointerType === "touch" ? 36 : 24);
    if (hit) selectNode(hit, true);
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
      const hit = pick(event.clientX, event.clientY, 20);
      setHovered(hit);
    });
  });
  interactive.addEventListener("pointerleave", () => setHovered(null));
  interactive.addEventListener("wheel", () => {
    introActive = false;
    focusTween = null;
  }, { passive: true });
  window.addEventListener("keydown", (event) => {
    if (event.key === "Escape") closeCard();
  });

  /* -------------------------------------------------------------------- loop */
  let rafId = 0;
  let lastTime = performance.now();
  const animate = (now: number): void => {
    rafId = requestAnimationFrame(animate);
    if (document.hidden) return;
    const delta = Math.min(0.05, (now - lastTime) / 1000);
    lastTime = now;
    if (introActive) {
      const t = Math.min(1, (now - introStart) / 1900);
      const ease = 1 - Math.pow(1 - t, 3);
      camera.position.lerpVectors(INTRO_POS, HOME_POS, ease);
      if (t >= 1) introActive = false;
    }
    if (focusTween) {
      const t = Math.min(1, (now - focusTween.start) / 620);
      const ease = 1 - Math.pow(1 - t, 3);
      camera.position.lerpVectors(focusTween.fromPos, focusTween.toPos, ease);
      controls.target.lerpVectors(focusTween.fromTarget, focusTween.toTarget, ease);
      if (t >= 1) focusTween = null;
    }
    bgStars.rotation.y += delta * 0.005;
    for (let i = 0; i < starObjs.length; i += 1) {
      const obj = starObjs[i];
      const pulse = 1 + Math.sin(now * 0.0012 + i * 1.7) * 0.045;
      if (!selectedPath.has(obj.node.id)) {
        obj.halo.scale.setScalar((baseHaloScale.get(obj) ?? obj.baseHalo) * pulse);
      }
    }
    controls.update();
    renderer.render(scene, camera);
    projectAll();
    layoutLabels();
  };

  renderer.render(scene, camera);
  projectAll();
  layoutLabels();
  rafId = requestAnimationFrame(animate);
  requestAnimationFrame(() => {
    loadingEl?.classList.add("is-done");
    root.setAttribute("aria-busy", "false");
  });
  window.addEventListener("pagehide", () => cancelAnimationFrame(rafId), { once: true });
}
